import { z } from "zod";

import { argentinePhone, optionalArgentinePhone } from "@/lib/phone";

/**
 * Mensajes propios y no los de `modules/users/schemas.ts`: aquéllos le hablan
 * a quien se registra, y acá la vendedora carga a otra persona.
 */

export const ASSIGNABLE_ROLES = [
  {
    value: "customer",
    label: "Comprador",
    hint: "Compra en la tienda y ve sus propias compras.",
  },
  {
    value: "admin",
    label: "Administradora",
    hint: "Entra al panel: catálogo, órdenes, devoluciones y usuarios.",
  },
] as const;

export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number]["value"];

const role = z.enum(["customer", "admin"], "Elegí un rol.");

const name = z
  .string()
  .trim()
  .min(2, "Escribí el nombre.")
  .max(60, "Ese nombre es demasiado largo.");

/** Dos apellidos son normales: no se valida como una sola palabra. */
const lastName = z
  .string()
  .trim()
  .min(2, "Escribí el apellido.")
  .max(60, "Ese apellido es demasiado largo.");

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Ese email no parece válido."));

export const ADMIN_PHONE_MESSAGES = {
  required: "Escribí un teléfono para poder coordinar.",
  invalid:
    "Ese teléfono no parece válido. Escribilo con característica, por ejemplo 11 5555 5555.",
};

const phone = argentinePhone(ADMIN_PHONE_MESSAGES);

export const createUserInput = z.object({
  firstName: name,
  lastName: lastName,
  email,
  phone: phone,
  role,
});

/** El email no se edita, igual que en «Mis datos» (ver `profile.ts`). */
export const editUserInput = z.object({
  id: z.uuid(),
  firstName: name,
  lastName: lastName,
  /** Vacío solo si la cuenta no tenía (§5.3): lo decide `editUser`. */
  phone: optionalArgentinePhone(ADMIN_PHONE_MESSAGES),
});

export const roleChangeInput = z.object({
  id: z.uuid(),
  role,
});

export const passwordResetInput = z.object({ id: z.uuid() });

/** No es una nota interna: es lo que la persona lee al entrar (§13.5). */
export const MAX_REASON_LENGTH = 500;

export const banInput = z.object({
  id: z.uuid(),
  reason: z
    .string()
    .trim()
    .min(1, "Escribí el motivo: es lo que va a leer al intentar entrar.")
    .max(MAX_REASON_LENGTH, `Hasta ${MAX_REASON_LENGTH} caracteres.`),
});

export const unbanInput = z.object({ id: z.uuid() });

/** Sin motivo: el de la baja lo escribió el comprador al pedirla. */
export const closureInput = z.object({ id: z.uuid() });
