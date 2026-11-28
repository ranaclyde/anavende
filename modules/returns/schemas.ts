import { z } from "zod";

// No es `server-only`: el diálogo usa los topes para limitar los campos.
export const MAX_REASON_LENGTH = 300;

/** Obligatorio: `returns.reason` es `NOT NULL` (§5.7). */
const requiredReason = z
  .string()
  .trim()
  .min(1, "Contá por qué se devuelve.")
  .max(MAX_REASON_LENGTH, `Hasta ${MAX_REASON_LENGTH} caracteres.`);

/**
 * El tope «no más de lo vendido ni de lo ya devuelto» no se valida acá: se
 * calcula contra la base con la orden bloqueada (`record.ts`).
 *
 * `restocks` no tiene valor por omisión a propósito: un `default` escribiría
 * stock que nadie confirmó.
 */
const returnLine = z.object({
  /** El renglón de la orden, no la variante: una orden puede repetir producto. */
  itemId: z.uuid(),
  quantity: z.number().int().min(1).max(9999),
  restocks: z.boolean(),
  /** Solo se pide cuando no repone. */
  reason: z
    .string()
    .trim()
    .max(MAX_REASON_LENGTH, `Hasta ${MAX_REASON_LENGTH} caracteres.`)
    .optional(),
});

export const adminReturnInput = z.object({
  orderNumber: z.number().int().positive(),
  reason: requiredReason,
  items: z
    .array(returnLine)
    .min(1, "Elegí al menos un producto para devolver."),
});

/** RF-25: no se edita, se anula revirtiendo el stock. Motivo obligatorio. */
export const voidReturnInput = z.object({
  returnId: z.uuid(),
  reason: requiredReason,
});
