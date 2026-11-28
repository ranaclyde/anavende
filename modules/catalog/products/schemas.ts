import "server-only";

import { z } from "zod";

import { normalizeAmount, compare, isMoney, money } from "@/lib/money";
import {
  TEXT_LIMIT,
  textLength,
  sanitizeMarkdown,
} from "@/modules/content/markdown";

// `server-only` a propósito: la validación sanitiza, y el formulario no tiene
// que poder importarla.

const name = z
  .string()
  .trim()
  .min(2, "El nombre necesita al menos 2 caracteres.")
  .max(120, "El nombre no puede pasar de 120 caracteres.");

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

/** Se valida como texto: pasarlo a `number` pierde precisión (TECHNICAL-SPEC §7.1). */
const amount = (message: string) =>
  z
    .string()
    .trim()
    // Acepta coma decimal y punto de miles.
    .transform(normalizeAmount)
    .refine(isMoney, { message: message })
    .transform(money);

const price = amount("Poné un precio, con hasta dos decimales.").refine(
  (v) => compare(v, "0.00") > 0,
  { message: "El precio tiene que ser mayor que cero." },
);

const discount = amount("Poné un descuento, con hasta dos decimales.").refine(
  (v) => compare(v, "0.00") >= 0,
  { message: "El descuento no puede ser negativo." },
);

/** Vacío se guarda como `NULL`. */
const sku = z
  .string()
  .trim()
  .max(120, "El SKU no puede pasar de 120 caracteres.")
  .default("")
  .transform((v) => v || null);

const fields = {
  name: name,
  sku,
  description: description,
  brandId: z.uuid("Elegí una marca."),
  categoryId: z.uuid("Elegí una categoría."),
  price: price,
  // Un monto, no un porcentaje (RN-04b). `0` = sin oferta.
  discount: discount.default("0.00"),
  isFeatured: z.boolean().default(false),
  isActive: z.boolean().default(true),
};

/** RN-04b. El error va en `discount` para que el formulario lo muestre ahí. */
const discountRule = (
  value: { price: string; discount: string },
  ctx: z.RefinementCtx,
) => {
  // Zod corre esto aunque un campo ya haya fallado, con el texto crudo:
  // `compare` lanzaría y saldría como INTERNAL en vez de un error de tipeo.
  if (!isMoney(value.price) || !isMoney(value.discount)) return;

  if (compare(value.discount, value.price) >= 0) {
    ctx.addIssue({
      code: "custom",
      path: ["discount"],
      message: "El descuento tiene que ser menor que el precio.",
    });
  }
};

export const createProductInput = z.object(fields).superRefine(discountRule);

export const editProductInput = z
  .object({ id: z.uuid(), ...fields })
  .superRefine(discountRule);

export const productIdInput = z.object({ id: z.uuid() });

export const productStatusInput = z.object({
  id: z.uuid(),
  isActive: z.boolean(),
});

export const productFeaturedInput = z.object({
  id: z.uuid(),
  isFeatured: z.boolean(),
});

export type CreateProductInput = z.infer<typeof createProductInput>;
export type EditProductInput = z.infer<typeof editProductInput>;

export type ProductField = keyof typeof fields;
