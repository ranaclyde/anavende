import { z } from "zod";

// No es `server-only`: el formulario usa el tope para contar caracteres.

export const MAX_REASON_LENGTH = 500;

export const closureRequestInput = z.object({
  reason: z
    .string()
    .trim()
    .min(1, "Contanos por qué te querés ir: es obligatorio.")
    .max(MAX_REASON_LENGTH, `Hasta ${MAX_REASON_LENGTH} caracteres.`),
});

export const noInput = z.object({});
