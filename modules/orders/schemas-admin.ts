import { z } from "zod";

// Sin `server-only`: el diálogo usa el tope para limitar el campo.

export const MAX_REASON_LENGTH = 300;

/**
 * Sin `.transform()` a `null`: el envoltorio tipa la entrada con la salida del
 * esquema y obligaría a mandar el campo siempre. La cadena vacía la convierte la acción.
 */
export const adminCancelInput = z.object({
  orderNumber: z.number().int().positive(),
  reason: z
    .string()
    .trim()
    .max(MAX_REASON_LENGTH, `Hasta ${MAX_REASON_LENGTH} caracteres.`)
    .optional(),
});

export const adminOrderInput = z.object({
  orderNumber: z.number().int().positive(),
});
