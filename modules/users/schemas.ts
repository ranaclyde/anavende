import { z } from "zod";

import { internalRedirectTarget } from "@/lib/redirect-target";
import { argentinePhone, optionalArgentinePhone } from "@/lib/phone";

export const PHONE_MESSAGES = {
  required: "Necesitamos tu teléfono para coordinar la entrega.",
  invalid:
    "Ese teléfono no parece válido. Escribilo con característica, por ejemplo 11 5555 5555.",
};

export const phone = argentinePhone(PHONE_MESSAGES);

/** El apellido no se valida como una sola palabra: hay dos apellidos. */
const name = z
  .string()
  .trim()
  .min(2, "Escribí tu nombre.")
  .max(60, "Ese nombre es demasiado largo.");

const lastName = z
  .string()
  .trim()
  .min(2, "Escribí tu apellido.")
  .max(60, "Ese apellido es demasiado largo.");

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Ese email no parece válido."));

const password = z
  .string()
  .min(8, "La contraseña tiene que tener al menos 8 caracteres.")
  .max(72, "La contraseña no puede pasar de 72 caracteres.");

/**
 * Se limpia en vez de rechazarse: un destino con host (`//otro.com` también)
 * haría del email un redirector abierto, pero rechazarlo frenaría un alta
 * legítima por un parámetro que la persona no ve.
 */
const returnPath = z.string().transform(internalRedirectTarget).optional();

/**
 * Turnstile: lo valida GoTrue, acá solo se acota. Opcional porque sin
 * `NEXT_PUBLIC_TURNSTILE_SITE_KEY` no hay widget y GoTrue no lo pide.
 */
const captcha = z.string().trim().max(4096).optional();

export const signUpSchema = z.object({
  firstName: name,
  lastName: lastName,
  email,
  phone: phone,
  password: password,
  returnTo: returnPath,
  captcha,
});

export const signInSchema = z.object({
  email,
  password: z.string().min(1, "Escribí tu contraseña."),
  captcha,
});

export const resendSchema = z.object({
  email,
  returnTo: returnPath,
  captcha,
});

export const passwordResetSchema = z.object({ email, captcha });

/** El email no se edita: el objeto descarta lo que no declara. */
export const myProfileSchema = z.object({
  firstName: name,
  lastName: lastName,
  /** Vacío solo si la cuenta no tenía: lo decide `updateProfile`. */
  phone: optionalArgentinePhone(PHONE_MESSAGES),
});

/**
 * La actual es opcional acá porque quien entró solo por Google no tiene una;
 * que haga falta lo decide la acción, con la sesión.
 */
export const setPasswordSchema = z
  .object({
    newPassword: password,
    repeated: z.string(),
  })
  .refine((v) => v.newPassword === v.repeated, {
    path: ["repeated"],
    error: "Las dos contraseñas tienen que ser iguales.",
  });

export const changePasswordSchema = z
  .object({
    current: z.string().max(72).optional(),
    newPassword: password,
    repeated: z.string(),
  })
  .refine((v) => v.newPassword === v.repeated, {
    path: ["repeated"],
    error: "Las dos contraseñas tienen que ser iguales.",
  });
