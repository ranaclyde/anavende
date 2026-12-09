import "server-only";

import { eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { userProfiles } from "@/db/schema";
import { getSiteUrl } from "@/lib/env";
import { domainError } from "@/lib/errors";
import { createServiceClient } from "@/lib/supabase/service";
import { deleteAvatarFiles } from "@/modules/media/upload";
import { countAdmins } from "@/modules/users/admin/queries";
import {
  ADMIN_PHONE_MESSAGES,
  type AssignableRole,
} from "@/modules/users/admin/schemas";
import { phoneRequired, withPhoneRule } from "@/modules/users/profile";

// Cuentas ajenas: todo va por el cliente de servicio. No hay «eliminar
// usuario» a propósito (§5.6): `orders.user_id` es `RESTRICT`.

const NEW_PASSWORD_PATH = "/recuperar/nueva-contrasena";

function newPasswordUrl(): string {
  return `${getSiteUrl()}/api/auth/confirmar?next=${encodeURIComponent(
    NEW_PASSWORD_PATH,
  )}`;
}

type NewUserData = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  role: AssignableRole;
};

/** Si el perfil falla, se borra la identidad: los dos o ninguno (§13.4). */
export async function inviteUser(input: NewUserData): Promise<{ id: string }> {
  const [existing] = await db.execute<{ id: string }>(sql`
    SELECT id FROM user_profiles WHERE lower(email) = lower(${input.email})`);

  if (existing) throw emailTaken();

  const service = createServiceClient();
  const { data, error } = await service.auth.admin.inviteUserByEmail(
    input.email,
    {
      data: {
        full_name: `${input.firstName} ${input.lastName}`,
        first_name: input.firstName,
      },
      // E3 no usa este destino (ver `lib/email/generate.mts`); se manda igual.
      redirectTo: newPasswordUrl(),
    },
  );

  if (error || !data?.user) {
    // Una identidad sin perfil (alta social a medias) no la ve la consulta
    // de arriba.
    if (error?.code === "email_exists" || error?.status === 422) {
      throw emailTaken();
    }
    throw new Error(`inviteUserByEmail falló: ${error?.message}`);
  }

  try {
    await db.insert(userProfiles).values({
      id: data.user.id,
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      phone: input.phone,
      role: input.role,
    });
  } catch (e) {
    await service.auth.admin.deleteUser(data.user.id);
    throw e;
  }

  return { id: data.user.id };
}

function emailTaken() {
  return domainError("VALIDATION", {
    fields: {
      properties: {
        email: { errors: ["Ya hay una cuenta con ese email."] },
      },
    },
  });
}

export async function editUser(data: {
  id: string;
  firstName: string;
  lastName: string;
  phone?: string;
}): Promise<{ metadataError: string | null }> {
  const rows = await db
    .update(userProfiles)
    .set({
      firstName: data.firstName,
      lastName: data.lastName,
      phone: data.phone,
      updatedAt: sql`now()`,
    })
    .where(withPhoneRule(data.id, data.phone))
    .returning({ id: userProfiles.id });

  if (rows.length === 0) {
    const [exists] = await db
      .select({ id: userProfiles.id })
      .from(userProfiles)
      .where(eq(userProfiles.id, data.id))
      .limit(1);
    if (!exists) throw domainError("NOT_FOUND");
    throw phoneRequired(ADMIN_PHONE_MESSAGES.required);
  }

  // Los emails de GoTrue saludan con `user_metadata`, no con el perfil.
  const { error } = await createServiceClient().auth.admin.updateUserById(
    data.id,
    {
      user_metadata: {
        full_name: `${data.firstName} ${data.lastName}`,
        first_name: data.firstName,
      },
    },
  );

  // No se falla por esto: el perfil ya se guardó. La acción lo reporta.
  return { metadataError: error?.message ?? null };
}

/**
 * Además de RF-26 (no quitarse el rol a sí misma), no se le quita a la última
 * administradora: la tienda quedaría sin panel hasta un `UPDATE` a mano.
 */
export async function changeUserRole(data: {
  id: string;
  role: AssignableRole;
  actorId: string;
}): Promise<{ changed: boolean }> {
  const [user] = await db.execute<{ role: string }>(sql`
    SELECT role FROM user_profiles WHERE id = ${data.id}`);

  if (!user) throw domainError("NOT_FOUND");

  if (user.role === data.role) return { changed: false };

  if (data.id === data.actorId) {
    throw domainError("FORBIDDEN", {
      message:
        "No podés cambiarte el rol a vos misma. Si querés dejar de ser " +
        "administradora, pedíselo a otra administradora.",
    });
  }

  if (user.role === "admin" && (await countAdmins()) <= 1) {
    throw domainError("VALIDATION", {
      message:
        "Es la única administradora que queda. Nombrá a otra antes de " +
        "quitarle el rol: si no, nadie va a poder entrar al panel.",
    });
  }

  await db
    .update(userProfiles)
    .set({ role: data.role, updatedAt: sql`now()` })
    .where(eq(userProfiles.id, data.id));

  return { changed: true };
}

/**
 * Por un cliente sin cookies: con el del servidor, el desafío PKCE quedaría
 * contra el navegador de la administradora y no el de quien abre el enlace.
 * Y con la clave de servicio, que GoTrue exime del captcha en `/recover`.
 */
export async function sendRecovery(id: string): Promise<{
  email: string;
}> {
  const [user] = await db.execute<{
    email: string;
    isBanned: boolean;
    closed: boolean;
  }>(sql`
    SELECT email,
           is_banned AS "isBanned",
           closed_at IS NOT NULL AS closed
      FROM user_profiles WHERE id = ${id}`);

  if (!user) throw domainError("NOT_FOUND");

  if (user.isBanned || user.closed) {
    throw domainError("VALIDATION", {
      message: user.closed
        ? "Esa cuenta está dada de baja: revertí la baja primero y después " +
          "mandale el email."
        : "Esa cuenta está bloqueada: desbloqueala primero y después mandale " +
          "el email.",
    });
  }

  const { error } = await createServiceClient().auth.resetPasswordForEmail(
    user.email,
    {
      redirectTo: newPasswordUrl(),
    },
  );

  if (error) throw new Error(`resetPasswordForEmail falló: ${error.message}`);

  return { email: user.email };
}

/**
 * Primero la base y después GoTrue, y el orden no se cambia (§13.5): al revés,
 * un fallo de la base dejaría a alguien afuera sin motivo registrado. La
 * sesión abierta la cierra `proxy.ts`.
 */
export async function banUser(data: {
  id: string;
  reason: string;
  actorId: string;
}): Promise<{ banned: boolean; authError: string | null }> {
  if (data.id === data.actorId) {
    throw domainError("FORBIDDEN", {
      message:
        "No podés bloquear tu propia cuenta: te dejaría afuera del panel en " +
        "la pantalla siguiente.",
    });
  }

  const alreadyDone = await db.transaction(async (tx) => {
    // Sin el `FOR NO KEY UPDATE`, dos pedidos a la vez escribirían dos filas
    // de historial.
    const [user] = await tx.execute<{
      role: string;
      isBanned: boolean;
      closed: boolean;
    }>(sql`
      SELECT role,
             is_banned AS "isBanned",
             closed_at IS NOT NULL AS closed
        FROM user_profiles
       WHERE id = ${data.id}
         FOR NO KEY UPDATE`);

    if (!user) throw domainError("NOT_FOUND");
    if (user.isBanned) return true;

    // Las dos marcas juntas dejarían al ingreso sin saber qué mensaje dar.
    if (user.closed) {
      throw domainError("VALIDATION", {
        message:
          "Esa cuenta está dada de baja: ya no puede entrar, así que no hace " +
          "falta bloquearla.",
      });
    }

    if (user.role === "admin" && (await countAdmins()) <= 1) {
      throw domainError("VALIDATION", {
        message:
          "Es la única administradora que queda. Nombrá a otra antes de " +
          "bloquearla: si no, nadie va a poder entrar al panel.",
      });
    }

    await tx.execute(sql`
      UPDATE user_profiles
         SET is_banned  = true,
             ban_reason = ${data.reason},
             banned_at  = now(),
             banned_by  = ${data.actorId},
             updated_at = now()
       WHERE id = ${data.id}`);

    await tx.execute(sql`
      INSERT INTO user_status_history (user_id, event, reason, actor_user_id)
      VALUES (${data.id}, 'bloqueo', ${data.reason}, ${data.actorId})`);

    return false;
  });

  if (alreadyDone) return { banned: false, authError: null };

  return {
    banned: true,
    authError: await syncAuth(data.id),
  };
}

export async function unbanUser(data: {
  id: string;
  actorId: string;
}): Promise<{ unbanned: boolean; authError: string | null }> {
  const was = await db.transaction(async (tx) => {
    const [user] = await tx.execute<{ isBanned: boolean }>(sql`
      SELECT is_banned AS "isBanned"
        FROM user_profiles
       WHERE id = ${data.id}
         FOR NO KEY UPDATE`);

    if (!user) throw domainError("NOT_FOUND");
    if (!user.isBanned) return false;

    await tx.execute(sql`
      UPDATE user_profiles
         SET is_banned  = false,
             ban_reason = NULL,
             banned_at  = NULL,
             banned_by  = NULL,
             updated_at = now()
       WHERE id = ${data.id}`);

    await tx.execute(sql`
      INSERT INTO user_status_history (user_id, event, actor_user_id)
      VALUES (${data.id}, 'desbloqueo', ${data.actorId})`);

    return true;
  });

  if (!was) return { unbanned: false, authError: null };

  return { unbanned: true, authError: await syncAuth(data.id) };
}

/**
 * Solo lo que el comprador pidió (`CHECK` `closed_was_requested`, §13.5b).
 * Mismo orden que el bloqueo: primero la base, después GoTrue. Se lleva la
 * foto, y revertir la baja no la trae.
 */
export async function executeClosure(data: {
  id: string;
  actorId: string;
}): Promise<{ executed: boolean; authError: string | null }> {
  const done = await db.transaction(async (tx) => {
    const [user] = await tx.execute<{
      requested: boolean;
      alreadyThere: boolean;
      reason: string | null;
      photo: string | null;
    }>(sql`
      SELECT closure_requested_at IS NOT NULL AS requested,
             closed_at            IS NOT NULL AS "alreadyThere",
             closure_reason                   AS reason,
             avatar_key                       AS photo
        FROM user_profiles
       WHERE id = ${data.id}
         FOR NO KEY UPDATE`);

    if (!user) throw domainError("NOT_FOUND");
    if (user.alreadyThere) return null;

    // Pudo retirarlo mientras la administradora miraba la ficha.
    if (!user.requested) {
      throw domainError("INVALID_ORDER_STATE", {
        message:
          "Esa cuenta ya no tiene la baja pedida: la persona retiró el " +
          "pedido. Actualizá la página.",
      });
    }

    // En la misma sentencia que la marca: no hay cuenta dada de baja con foto.
    await tx.execute(sql`
      UPDATE user_profiles
         SET closed_at  = now(),
             closed_by  = ${data.actorId},
             avatar_key = NULL,
             updated_at = now()
       WHERE id = ${data.id}`);

    await tx.execute(sql`
      INSERT INTO user_status_history (user_id, event, reason, actor_user_id)
      VALUES (${data.id}, 'baja', ${user.reason}, ${data.actorId})`);

    return { photo: user.photo };
  });

  if (!done) return { executed: false, authError: null };

  // Recién después del commit: antes, un rollback dejaría la foto rota.
  if (done.photo) await deleteAvatarFiles(done.photo);

  return {
    executed: true,
    authError: await syncAuth(data.id),
  };
}

/**
 * Limpia también el pedido y su motivo, o la cuenta volvería a solo lectura.
 * El motivo queda en la fila `baja` del historial.
 */
export async function revertClosure(data: {
  id: string;
  actorId: string;
}): Promise<{ reverted: boolean; authError: string | null }> {
  const was = await db.transaction(async (tx) => {
    const [user] = await tx.execute<{ closed: boolean }>(sql`
      SELECT closed_at IS NOT NULL AS closed
        FROM user_profiles
       WHERE id = ${data.id}
         FOR NO KEY UPDATE`);

    if (!user) throw domainError("NOT_FOUND");
    if (!user.closed) return false;

    await tx.execute(sql`
      UPDATE user_profiles
         SET closed_at            = NULL,
             closed_by            = NULL,
             closure_requested_at = NULL,
             closure_reason       = NULL,
             updated_at           = now()
       WHERE id = ${data.id}`);

    await tx.execute(sql`
      INSERT INTO user_status_history (user_id, event, actor_user_id)
      VALUES (${data.id}, 'reversion_de_baja', ${data.actorId})`);

    return true;
  });

  if (!was) return { reverted: false, authError: null };

  return { reverted: true, authError: await syncAuth(data.id) };
}

/** Cien años: GoTrue guarda una fecha (`banned_until`), no un booleano. */
const NO_EXPIRY = "876000h";

/**
 * No recibe qué escribir: lo deduce del perfil, porque bloqueo y baja
 * comparten `ban_duration` (§13.5b) y escribir `none` a ciegas al desbloquear
 * le devolvería el ingreso a una cuenta dada de baja. No se reintenta: se
 * devuelve el error para que la pantalla lo diga (§13.5).
 */
async function syncAuth(id: string): Promise<string | null> {
  const [profile] = await db.execute<{ locked: boolean }>(sql`
    SELECT is_banned OR closed_at IS NOT NULL AS locked
      FROM user_profiles WHERE id = ${id}`);

  const { error } = await createServiceClient().auth.admin.updateUserById(id, {
    ban_duration: profile?.locked ? NO_EXPIRY : "none",
  });
  return error?.message ?? null;
}
