import "server-only";

import { z } from "zod";

import {
  TEXT_LIMIT,
  textLength,
  sanitizeMarkdown,
} from "@/modules/content/markdown";
import {
  discountRule,
  productFields,
} from "@/modules/catalog/products/schemas";

/**
 * Se sanitiza en la validación, no en el handler, para que no se olvide. El
 * límite se mide después de sanitizar y sobre el texto, no sobre el Markdown.
 */
const description = z
  .string()
  .default("")
  .transform(sanitizeMarkdown)
  .refine((md) => textLength(md) <= TEXT_LIMIT, {
    message: `La descripción no puede pasar de ${TEXT_LIMIT.toLocaleString("es-AR")} caracteres.`,
  });

const fields = { ...productFields, description };

export const createProductInput = z.object(fields).superRefine(discountRule);

export const editProductInput = z
  .object({ id: z.uuid(), ...fields })
  .superRefine(discountRule);
