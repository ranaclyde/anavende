import { z } from "zod";

import { MAX_PER_VARIANT } from "@/modules/media/sizes";

// No es `server-only`: el formulario lo usa para avisar antes de enviar.

/**
 * A mano no puede ser negativo aunque la columna lo admita: el negativo lo
 * produce una venta (RF-24), no un campo de formulario.
 */
const stock = z
  .number({ error: "Poné cuántas unidades hay, en números enteros." })
  .int("El stock se cuenta en unidades enteras.")
  .min(
    0,
    "El stock no puede ser negativo. Se ajusta con una venta o una devolución, no a mano.",
  )
  // Atrapa pegar el precio en el campo del stock.
  .max(1_000_000, "Ese número es demasiado grande. Revisalo.");

/** `null` = variante única: el producto no se vende por color (RF-16). */
const colorId = z.uuid("Elegí un color.").nullable();

/** `null` = de un solo color. Opcional para quien no lo manda. */
const secondaryColorId = z
  .uuid("Elegí el segundo color.")
  .nullable()
  .default(null);

/** Lo mismo que el CHECK `secondary_color_valid`, con un mensaje. */
function validSecondColor<
  T extends { colorId: string | null; secondaryColorId: string | null },
>(v: T, ctx: z.RefinementCtx) {
  if (!v.secondaryColorId) return;
  if (!v.colorId) {
    ctx.addIssue({
      code: "custom",
      path: ["secondaryColorId"],
      message: "Elegí primero un color. «Único» no lleva segundo color.",
    });
  } else if (v.secondaryColorId === v.colorId) {
    ctx.addIssue({
      code: "custom",
      path: ["secondaryColorId"],
      message: "El segundo color tiene que ser distinto del primero.",
    });
  }
}

export const createVariantInput = z
  .object({
    productId: z.uuid(),
    colorId,
    secondaryColorId,
    stockTotal: stock,
    isActive: z.boolean().default(true),
  })
  .superRefine(validSecondColor);

export const editVariantInput = z
  .object({
    id: z.uuid(),
    colorId,
    secondaryColorId,
    stockTotal: stock,
    isActive: z.boolean().default(true),
  })
  .superRefine(validSecondColor);

/** El valor del selector para la variante sin color. */
export const ONLY_VARIANT = "unico";

/**
 * El formulario (TS §6.4): los colores salen de los selectores como texto —
 * «Único» es un valor más, y vacío es «ninguno»— y el stock se escribe. La
 * salida es lo que piden `createVariantInput` y `editVariantInput`.
 */
export const variantFormInput = z
  .object({
    colorId: z
      .string()
      .min(1, "Elegí un color, o «Único» si no se vende por color.")
      .transform((v) => (v === ONLY_VARIANT ? null : v))
      .pipe(colorId),
    secondaryColorId: z
      .string()
      .transform((v) => v || null)
      .pipe(z.uuid("Elegí el segundo color.").nullable()),
    stockTotal: z
      .string()
      .trim()
      // `Number` daría 1,5 o 1e3: lo que no es un entero no pasa.
      .regex(/^\d{1,7}$/, "Poné cuántas unidades hay, en números enteros.")
      .pipe(z.coerce.number())
      .pipe(stock),
    isActive: z.boolean(),
  })
  // El segundo puede haber quedado elegido de antes de pasar a «Único».
  .transform((v) => ({
    ...v,
    secondaryColorId: v.colorId ? v.secondaryColorId : null,
  }))
  .superRefine(validSecondColor);

export const variantIdInput = z.object({ id: z.uuid() });

export const productIdInput = z.object({ productId: z.uuid() });

/**
 * Manda todas las variantes, no solo las que cambiaron: `adjust()` no asienta
 * movimiento cuando la diferencia es cero.
 */
export const restock = z.object({
  productId: z.uuid(),
  adjustments: z
    .array(z.object({ variantId: z.uuid(), newTotal: stock }))
    .min(1, "No hay ningún color al que ponerle stock.")
    .max(50),
});

/** `sourceId: null` = volver a las imágenes propias. */
export const imageSourceInput = z.object({
  id: z.uuid(),
  sourceId: z.uuid().nullable(),
});

/** El orden completo, no un movimiento: si no coincide con la base, se rechaza. */
export const imageOrderInput = z.object({
  variantId: z.uuid(),
  ids: z.array(z.uuid()).min(1).max(MAX_PER_VARIANT),
});

export const imageIdInput = z.object({ id: z.uuid() });
