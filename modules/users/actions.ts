"use server";

import * as Sentry from "@sentry/nextjs";
import { eq, sql } from "drizzle-orm";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { db } from "@/db";
import { userProfiles } from "@/db/schema";
import { action } from "@/lib/action";
import { getSiteUrl } from "@/lib/env";
import { domainError } from "@/lib/errors";
import { rateLimitOrThrow } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { removeAvatar } from "@/modules/media/upload";
import { isShopClosedFor } from "@/modules/settings/maintenance";
import { noInput } from "@/modules/users/closure/schemas";
import { passwordMatches } from "@/modules/users/password";
import { importGooglePhoto } from "@/modules/users/google-profile";
import { updateProfile } from "@/modules/users/profile";
import {
  changePasswordSchema,
  completeProfileSchema,
  setPasswordSchema,
  signInSchema,
  myProfileSchema,
  signUpSchema,
  passwordResetSchema,
  resendSchema,
} from "@/modules/users/schemas";

const MINUTE = 60_000;

function withCaptcha(token: string | undefined) {
  return token ? { captchaToken: token } : {};
}

/** No dice nada de la cuenta: se informa igual en todas las pantallas. */
function captchaFailed() {
  return domainError("VALIDATION", {
    message:
      "No pudimos comprobar que sos una persona. Esperá a que termine la verificación de abajo y probá de nuevo.",
  });
}

const QUOTAS = {
  signIn: { max: 10, windowMs: 5 * MINUTE },
  signUp: { max: 5, windowMs: 60 * MINUTE },
  resend: { max: 5, windowMs: 15 * MINUTE },
  passwordReset: { max: 5, windowMs: 15 * MINUTE },
  currentPassword: { max: 10, windowMs: 15 * MINUTE },
};

function confirmationUrl(returnTo?: string) {
  const base = getSiteUrl();
  const target = returnTo ?? "/mi-cuenta";
  return `${base}/api/auth/confirmar?next=${encodeURIComponent(target)}`;
}

export const signUpUser = action
  .input(signUpSchema)
  .auth("public")
  .handler(async ({ input }) => {
    await rateLimitOrThrow("alta", QUOTAS.signUp);
    const supabase = await createClient();

    // `signUp` y no `admin.createUser` + `resend`: ver `sendVerification`.
    const { data: signUp, error: signUpError } = await supabase.auth.signUp({
      email: input.email,
      password: input.password,
      options: {
        // Las plantillas de GoTrue saludan con `user_metadata` (`{{ .Data }}`).
        data: {
          full_name: `${input.firstName} ${input.lastName}`,
          first_name: input.firstName,
        },
        emailRedirectTo: confirmationUrl(input.returnTo),
        ...withCaptcha(input.captcha),
      },
    });

    if (signUpError?.code === "captcha_failed") throw captchaFailed();

    // Tope de emails por hora de GoTrue: sin email, tampoco se crea la cuenta.
    if (signUpError?.code === "over_email_send_rate_limit") {
      throw domainError("VALIDATION", {
        message:
          "Ahora no podemos mandarte el email para confirmar la cuenta. Probá de nuevo en un rato.",
      });
    }

    if (signUpError || !signUp.user) {
      throw new Error(`signUp falló: ${signUpError?.message}`);
    }

    // `signUp` no da error si el email ya existe: devuelve `identities` vacío.
    if ((signUp.user.identities?.length ?? 0) === 0) {
      throw domainError("VALIDATION", {
        fields: {
          properties: {
            email: { errors: ["Ya hay una cuenta con ese email."] },
          },
        },
      });
    }

    // Si el perfil falla, se borra la identidad: los dos o ninguno (§13.4).
    try {
      await db.insert(userProfiles).values({
        id: signUp.user.id,
        firstName: input.firstName,
        lastName: input.lastName,
        email: input.email,
        phone: input.phone,
        role: "customer",
      });
    } catch (e) {
      await createServiceClient().auth.admin.deleteUser(signUp.user.id);
      throw e;
    }

    return { email: input.email, emailSent: true };
  });

/**
 * No usa `auth.resend()`: el `/resend` de GoTrue descarta el `code_challenge`,
 * no deja fila en `auth.flow_state` y el enlace vuelve por el flujo implícito
 * (`#access_token=…`), que nunca llega al servidor. `signInWithOtp` sí la deja.
 * `shouldCreateUser: false` evita que sea un alta encubierta.
 */
async function sendVerification(
  email: string,
  returnTo?: string,
  captcha?: string,
) {
  const supabase = await createClient();
  return supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: confirmationUrl(returnTo),
      shouldCreateUser: false,
      ...withCaptcha(captcha),
    },
  });
}

export const resendVerification = action
  .input(resendSchema)
  .auth("public")
  .handler(async ({ input }) => {
    await rateLimitOrThrow("reenvio", QUOTAS.resend);
    // Se responde igual haya o no cuenta, y también ante el freno por email:
    // GoTrue solo frena a una cuenta que existe, así que avisarlo la delataría.
    const { error } = await sendVerification(
      input.email,
      input.returnTo,
      input.captcha,
    );
    if (error?.code === "captcha_failed") throw captchaFailed();
    return { sent: true };
  });

/**
 * Contesta «enviado» haya o no cuenta, y también ante el freno por email, por
 * lo mismo que `resendVerification` (RF-06).
 */
export const requestPasswordReset = action
  .input(passwordResetSchema)
  .auth("public")
  .handler(async ({ input }) => {
    await rateLimitOrThrow("recuperacion", QUOTAS.passwordReset);
    const supabase = await createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(input.email, {
      redirectTo: confirmationUrl("/recuperar/nueva-contrasena"),
      ...withCaptcha(input.captcha),
    });

    if (error?.code === "captcha_failed") throw captchaFailed();
    if (error && error.code !== "over_email_send_rate_limit") {
      throw domainError("VALIDATION", {
        message: "No pudimos mandar el email. Probá de nuevo en un momento.",
      });
    }
    return { sent: true };
  });

const MISMATCH = "Ese email y esa contraseña no coinciden. Probá de nuevo.";
// Genérico a propósito: no dice quién sí puede entrar.
const SHOP_CLOSED =
  "El sitio está en mantenimiento. Por favor, intentá de nuevo más tarde.";

export const signInUser = action
  .input(signInSchema)
  .auth("public")
  .handler(async ({ input }) => {
    await rateLimitOrThrow("ingreso", QUOTAS.signIn);
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: input.email,
      password: input.password,
      options: withCaptcha(input.captcha),
    });

    if (!error) {
      // Se mira después de la contraseña: no le dice nada a quien no la sabe.
      if (await isShopClosedFor(data.user.id)) {
        await supabase.auth.signOut();
        throw domainError("FORBIDDEN", { message: SHOP_CLOSED });
      }
      return { ok: true as const };
    }

    // GoTrue mira el token antes que la cuenta: esto no dice si existe.
    if (error.code === "captcha_failed") throw captchaFailed();

    // GoTrue da `user_banned` aun con la contraseña equivocada: el motivo o la
    // fecha de baja salen solo si coincide (§13.5). Bloqueo y baja son lo
    // mismo para GoTrue; cuál es cuál lo dice el perfil (§13.5b).
    if (error.code === "user_banned") {
      if (!(await passwordMatches(input.email, input.password))) {
        throw domainError("VALIDATION", { message: MISMATCH });
      }

      const [profile] = await db
        .select({
          reason: userProfiles.banReason,
          closedAt: userProfiles.closedAt,
        })
        .from(userProfiles)
        .where(eq(sql`lower(${userProfiles.email})`, input.email))
        .limit(1);

      if (profile?.closedAt) {
        throw domainError("ACCOUNT_CLOSED", {
          closedOn: profile.closedAt.toISOString(),
        });
      }

      throw domainError("USER_BANNED", {
        reason: profile?.reason ?? null,
      });
    }

    if (error.code === "email_not_confirmed") {
      throw domainError("EMAIL_NOT_VERIFIED", { email: input.email });
    }

    throw domainError("VALIDATION", {
      message: MISMATCH,
    });
  });

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

export const completeProfile = action
  .input(completeProfileSchema)
  .auth("public")
  .handler(async ({ input }) => {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    const claims = data?.claims;

    if (!claims?.sub) {
      throw domainError("FORBIDDEN", {
        message: "Necesitás iniciar sesión para completar tu perfil.",
      });
    }

    const [existing] = await db
      .select({ id: userProfiles.id })
      .from(userProfiles)
      .where(eq(userProfiles.id, claims.sub))
      .limit(1);

    if (existing) return { alreadyDone: true };

    await db.insert(userProfiles).values({
      id: claims.sub,
      firstName: input.firstName,
      lastName: input.lastName,
      email: String(claims.email ?? ""),
      phone: input.phone,
      role: "customer",
    });

    await importGooglePhoto(claims.sub);

    return { alreadyDone: false };
  });

export const saveMyProfile = action
  .input(myProfileSchema)
  .auth("customer")
  .handler(async ({ input, ctx }) => {
    await updateProfile(ctx.session.profile.id, input);

    // Los emails de GoTrue saludan con `user_metadata`, no con el perfil. Si
    // falla, el perfil ya se guardó: se reporta y no se le dice «no pudimos».
    const supabase = await createClient();
    const { error } = await supabase.auth.updateUser({
      data: {
        full_name: `${input.firstName} ${input.lastName}`,
        first_name: input.firstName,
      },
    });
    if (error) {
      Sentry.captureException(error, {
        tags: { capa: "server-action", paso: "user_metadata" },
      });
    }

    refresh();
    return { saved: true };
  });

export const removeMyAvatar = action
  .input(noInput)
  .auth("customer")
  .handler(async ({ ctx }) => {
    await removeAvatar(ctx.session.profile.id);
    refresh();
    return { removed: true };
  });

/**
 * GoTrue no suma `email` a `providers` cuando una cuenta social define
 * contraseña: sin esta marca, «Mis datos» la dejaría cambiar sin pedir la
 * actual. Va en `app_metadata`, que la persona no puede escribir.
 */
async function markPasswordSet({ userId }: { userId: string }) {
  const { error } = await createServiceClient().auth.admin.updateUserById(
    userId,
    { app_metadata: { contrasena_definida: true } },
  );

  if (error) {
    Sentry.captureException(error, {
      tags: { capa: "server-action", paso: "app_metadata" },
    });
    return;
  }

  const supabase = await createClient();
  await supabase.auth.refreshSession();
  refresh();
}

const LINK_TTL_MS = 60 * 60 * 1000;

/**
 * Si la sesión salió de un enlace del email en la última hora. GoTrue anota
 * en `amr` `recovery` al canjear el de recuperación (PKCE) y `otp` al de la
 * invitación E3 (`token_hash`); un ingreso con contraseña o con Google no. Tener el enlace prueba que el email es suyo,
 * que es lo que reemplaza a la contraseña actual.
 */
async function comesFromRecentLink() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const methods = (data?.claims?.amr ?? []) as {
    method?: string;
    timestamp?: number;
  }[];
  return methods.some(
    (m) =>
      (m.method === "recovery" || m.method === "otp") &&
      typeof m.timestamp === "number" &&
      Date.now() - m.timestamp * 1000 < LINK_TTL_MS,
  );
}

function fieldError(field: string, message: string) {
  return domainError("VALIDATION", {
    fields: { properties: { [field]: { errors: [message] } } },
  });
}

export const definePassword = action
  .input(setPasswordSchema)
  .auth("customer")
  .handler(async ({ input, ctx }) => {
    if (!(await comesFromRecentLink())) {
      throw domainError("VALIDATION", {
        message:
          "El enlace para definir la contraseña venció. Pedí uno nuevo desde «Olvidé mi contraseña».",
      });
    }

    const supabase = await createClient();
    const { error } = await supabase.auth.updateUser({
      password: input.newPassword,
    });

    if (!error) {
      const { identity } = ctx.session;
      if (!identity.hasPassword) await markPasswordSet(identity);
      return { set: true };
    }

    if (error.code === "same_password") {
      throw fieldError("nueva", "Es la misma que ya tenías. Elegí otra.");
    }

    if (error.code === "weak_password") {
      throw fieldError(
        "nueva",
        "Esa contraseña es muy fácil de adivinar. Probá con una más larga.",
      );
    }

    throw new Error(`updateUser falló: ${error.message}`);
  });

export const changePassword = action
  .input(changePasswordSchema)
  .auth("customer")
  .handler(async ({ input, ctx }) => {
    const { identity } = ctx.session;

    if (identity.hasPassword) {
      if (!input.current) {
        throw fieldError("actual", "Escribí tu contraseña actual.");
      }
      if (!identity.email) {
        throw new Error("sesión con contraseña y sin email");
      }
      // El tope de GoTrue no aplica a `passwordMatches`: va el propio.
      await rateLimitOrThrow("contrasena-actual", QUOTAS.currentPassword);
      if (!(await passwordMatches(identity.email, input.current))) {
        throw fieldError("actual", "Esa no es tu contraseña actual.");
      }
    }

    const supabase = await createClient();
    const { error } = await supabase.auth.updateUser({
      password: input.newPassword,
    });

    if (!error) {
      if (!identity.hasPassword) await markPasswordSet(identity);
      return { changed: true };
    }

    if (error.code === "same_password") {
      throw fieldError("nueva", "Es la misma que ya tenés. Elegí otra.");
    }

    if (error.code === "weak_password") {
      throw fieldError(
        "nueva",
        "Esa contraseña es muy fácil de adivinar. Probá con una más larga.",
      );
    }

    // *Secure password change*: GoTrue pide reingresar pasadas 24 horas.
    if (error.code === "reauthentication_needed") {
      throw domainError("VALIDATION", {
        message:
          "Por seguridad, cerrá sesión y volvé a entrar antes de cambiarla.",
      });
    }

    throw new Error(`updateUser falló: ${error.message}`);
  });
