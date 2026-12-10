import { z } from "zod";

import { normalizeAmount, compare, isMoney, money } from "@/lib/money";

// Lo importa el formulario (TS §6.4). Lo que sanea la descripción vive en
// `schemas.server.ts`: el sanitizador arrastra el parseador.

const name = z
  .string()
  .trim()
  .min(2, "El nombre necesita al menos 2 caracteres.")
  .max(120, "El nombre no puede pasar de 120 caracteres.");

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

export const productFields = {
  name: name,
  sku,
  /** En el navegador, solo texto: el servidor la sanea y mide su largo. */
  description: z.string().default(""),
  brandId: z.uuid("Elegí una marca."),
  categoryId: z.uuid("Elegí una categoría."),
  price: price,
  // Un monto, no un porcentaje (RN-04b). `0` = sin oferta.
  discount: discount.default("0.00"),
  isFeatured: z.boolean().default(false),
  isActive: z.boolean().default(true),
};

/** RN-04b. El error va en `discount` para que el formulario lo muestre ahí. */
export const discountRule = (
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

/** El formulario: un descuento vacío es «sin oferta», como `0`. */
export const productFormInput = z
  .object({
    ...productFields,
    discount: z
      .string()
      .transform((v) => v.trim() || "0")
      .pipe(discount),
  })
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
