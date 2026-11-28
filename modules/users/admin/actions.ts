"use server";

import * as Sentry from "@sentry/nextjs";
import { refresh } from "next/cache";

import { action } from "@/lib/action";
import {
  banUser,
  changeUserRole,
  unbanUser,
  editUser,
  executeClosure,
  inviteUser,
  sendRecovery,
  revertClosure,
} from "@/modules/users/admin/operations";
import {
  createUserInput,
  closureInput,
  banInput,
  roleChangeInput,
  unbanInput,
  editUserInput,
  passwordResetInput,
} from "@/modules/users/admin/schemas";

/**
 * Todas `.auth("admin")`. El `id` viaja en la entrada, al revés de las
 * acciones del comprador: acá la barrera es el rol (§13.3, §13.8). Quien actúa
 * (`actorId`) sale siempre de la sesión, nunca de la entrada.
 */

export const createUser = action
  .input(createUserInput)
  .auth("admin")
  .handler(async ({ input }) => {
    const { id } = await inviteUser(input);
    refresh();
    return { id, email: input.email };
  });

/**
 * Devuelve los datos normalizados (el teléfono cambia de forma): si no, el
 * formulario cree que todavía hay cambios sin guardar.
 */
export const saveUserData = action
  .input(editUserInput)
  .auth("admin")
  .handler(async ({ input }) => {
    const { metadataError } = await editUser(input);

    if (metadataError) {
      Sentry.captureException(new Error(metadataError), {
        tags: { capa: "server-action", paso: "user_metadata" },
      });
    }

    refresh();
    return {
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone,
    };
  });

export const changeRole = action
  .input(roleChangeInput)
  .auth("admin")
  .handler(async ({ input, ctx }) => {
    const result = await changeUserRole({
      id: input.id,
      role: input.role,
      actorId: ctx.session.profile.id,
    });

    refresh();
    return result;
  });

export const sendPasswordReset = action
  .input(passwordResetInput)
  .auth("admin")
  .handler(async ({ input }) => {
    const { email } = await sendRecovery(input.id);
    return { email };
  });

export const banAccount = action
  .input(banInput)
  .auth("admin")
  .handler(async ({ input, ctx }) => {
    const result = await banUser({
      id: input.id,
      reason: input.reason,
      actorId: ctx.session.profile.id,
    });

    reportAuthError(result.authError, "bloquear");
    refresh();
    return result;
  });

export const unbanAccount = action
  .input(unbanInput)
  .auth("admin")
  .handler(async ({ input, ctx }) => {
    const result = await unbanUser({
      id: input.id,
      actorId: ctx.session.profile.id,
    });

    reportAuthError(result.authError, "desbloquear");
    refresh();
    return result;
  });

export const executeAccountClosure = action
  .input(closureInput)
  .auth("admin")
  .handler(async ({ input, ctx }) => {
    const result = await executeClosure({
      id: input.id,
      actorId: ctx.session.profile.id,
    });

    reportAuthError(result.authError, "baja");
    refresh();
    return result;
  });

export const revertAccountClosure = action
  .input(closureInput)
  .auth("admin")
  .handler(async ({ input, ctx }) => {
    const result = await revertClosure({
      id: input.id,
      actorId: ctx.session.profile.id,
    });

    reportAuthError(result.authError, "revertir_baja");
    refresh();
    return result;
  });

/** La base quedó bien y GoTrue no: se reporta, la pantalla no falla. */
function reportAuthError(error: string | null, step: string) {
  if (!error) return;
  Sentry.captureException(new Error(error), {
    tags: { capa: "server-action", paso: `auth_${step}` },
  });
}
