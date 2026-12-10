import { z } from "zod";

import { slugify } from "@/lib/slug";

const name = z
  .string()
  .trim()
  .min(2, "El nombre necesita al menos 2 caracteres.")
  .max(60, "El nombre no puede pasar de 60 caracteres.")
  // Uno hecho solo de signos deja el slug vacío.
  .refine((v) => slugify(v).length > 0, {
    message: "El nombre necesita al menos una letra o un número.",
  });

/** Con o sin `#`, 3 o 6 dígitos; se guarda siempre en minúscula y largo. */
const hex = z
  .string()
  .trim()
  .transform((v) => (v.startsWith("#") ? v : `#${v}`))
  .refine((v) => /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(v), {
    message: "Poné un color en formato #a1b2c3.",
  })
  .transform((v) => {
    const body = v.slice(1).toLowerCase();
    return body.length === 3
      ? `#${body[0]}${body[0]}${body[1]}${body[1]}${body[2]}${body[2]}`
      : `#${body}`;
  });

export const ITEM_TYPES = ["marca", "categoria", "color"] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

const isFeatured = z.boolean();

/**
 * En orden: el índice es la prioridad en los recomendados. Sin el campo, las
 * relaciones no se tocan; con una lista vacía, se quitan todas.
 */
const related = z
  .array(z.object({ id: z.uuid(), reciprocal: z.boolean().default(true) }))
  .max(50, "Son demasiadas categorías relacionadas.")
  .refine((l) => new Set(l.map((r) => r.id)).size === l.length, {
    message: "Una categoría está repetida entre las relacionadas.",
  })
  .optional();

/** Vacío se guarda como `null`. */
export const MAX_CATEGORY_TEXT = 300;
const categoryText = z
  .string()
  .trim()
  .max(
    MAX_CATEGORY_TEXT,
    `El texto no puede pasar de ${MAX_CATEGORY_TEXT} caracteres.`,
  )
  .transform((v) => (v === "" ? null : v))
  .optional();

export const createBrandInput = z.object({ name: name });
export const createCategoryInput = z.object({
  name: name,
  isFeatured: isFeatured.default(false),
  description: categoryText,
  related,
});
export const createColorInput = z.object({ name: name, hexCode: hex });

export const editBrandInput = z.object({ id: z.uuid(), name: name });
export const editCategoryInput = z.object({
  id: z.uuid(),
  name: name,
  isFeatured: isFeatured,
  description: categoryText,
  related,
});
export const editColorInput = z.object({
  id: z.uuid(),
  name: name,
  hexCode: hex,
});

/**
 * El formulario de marca, categoría y color (TS §6.4): los mismos campos para
 * los tres, y cada uno valida solo los suyos. Manda lo escrito, y el servidor
 * lo vuelve a transformar con el esquema de su tipo.
 */
export function catalogItemFormInput(kind: ItemType) {
  return z.object({
    name: name,
    hexCode: kind === "color" ? hex : z.string(),
    isFeatured: z.boolean(),
    description: kind === "categoria" ? categoryText : z.string(),
  });
}

export const itemRefInput = z.object({
  kind: z.enum(ITEM_TYPES),
  id: z.uuid(),
});

export const itemStatusInput = itemRefInput.extend({ isActive: z.boolean() });

/** Sin `tipo`: solo las categorías se destacan. */
export const categoryFeaturedInput = z.object({
  id: z.uuid(),
  isFeatured: isFeatured,
});

export const idInput = z.object({ id: z.uuid() });
