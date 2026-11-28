import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { imageUrlFor } from "@/modules/media/upload";

export type VariantImage = {
  id: string;
  url: string;
  /** La versión `detail`, para el visor. */
  large: string;
  altText: string | null;
  sortOrder: number;
  width: number;
  height: number;
};

export type AdminVariant = {
  id: string;
  /** `null` = variante única. */
  colorId: string | null;
  /** `null` = de un solo color. */
  secondaryColorId: string | null;
  colorName: string | null;
  colorHex: string | null;
  colorHex2: string | null;
  /** Con dos colores, es el de los dos (RN-11b). */
  colorIsActive: boolean | null;
  stockTotal: number;
  reservedStock: number;
  /** Puede ser negativo (RF-24). */
  available: number;
  isActive: boolean;
  /** De qué variante reutiliza las imágenes; `null` = usa las propias. */
  imagesSourceId: string | null;
  sourceColorName: string | null;
  /** Cuántas reutilizan las de esta. Si es > 0, borrarla las deja sin. */
  lentTo: number;
  /** Estén o no a la vista. Decide si puede pasar a reutilizar. */
  ownImages: number;
  /** Si hay alguna, borrar la desactiva (RN-11). */
  orders: number;
  /** Si hay alguno, borrar también la desactiva. */
  carts: number;
  /** Las propias, o las de la fuente. */
  images: VariantImage[];
};

type VariantRow = Omit<AdminVariant, "images">;

type ImageRow = {
  id: string;
  variantId: string;
  storageKey: string;
  altText: string | null;
  sortOrder: number;
  width: number;
  height: number;
};

export async function productVariants(
  productId: string,
): Promise<AdminVariant[]> {
  const [variants, images] = await Promise.all([
    db.execute<VariantRow>(sql`
      SELECT v.id,
             v.color_id          AS "colorId",
             v.secondary_color_id AS "secondaryColorId",
             c.name              AS "colorName",
             c.hex_code          AS "colorHex",
             c.hex_code_2        AS "colorHex2",
             c.is_active         AS "colorIsActive",
             v.stock_total       AS "stockTotal",
             v.reserved_stock    AS "reservedStock",
             v.stock_total - v.reserved_stock AS available,
             v.is_active         AS "isActive",
             v.images_source_id  AS "imagesSourceId",
             cf.name             AS "sourceColorName",
             (SELECT count(*) FROM product_variants o
               WHERE o.images_source_id = v.id)::int        AS "lentTo",
             (SELECT count(*) FROM variant_images i
               WHERE i.variant_id = v.id)::int              AS "ownImages",
             (SELECT count(DISTINCT oi.order_id) FROM order_items oi
               WHERE oi.variant_id = v.id)::int             AS orders,
             (SELECT count(*) FROM cart_items ci
               WHERE ci.variant_id = v.id)::int             AS carts
        FROM product_variants v
        LEFT JOIN variant_colors c   ON c.variant_id = v.id
        LEFT JOIN product_variants f ON f.id = v.images_source_id
        LEFT JOIN variant_colors cf  ON cf.variant_id = f.id
       WHERE v.product_id = ${productId}
       -- La variante única (sin color) va primero: en un producto de un solo
       -- color es la única fila, y en uno de varios no debería existir.
       ORDER BY v.sort_order,
                immutable_unaccent(lower(coalesce(c.name, '')))`),

    db.execute<ImageRow>(sql`
      SELECT i.id,
             i.variant_id  AS "variantId",
             i.storage_key AS "storageKey",
             i.alt_text    AS "altText",
             i.sort_order  AS "sortOrder",
             i.width, i.height
        FROM variant_images i
        JOIN product_variants v ON v.id = i.variant_id
       WHERE v.product_id = ${productId}
       ORDER BY i.sort_order, i.created_at`),
  ]);

  const byVariant = new Map<string, VariantImage[]>();
  for (const i of images) {
    const list = byVariant.get(i.variantId) ?? [];
    list.push({
      id: i.id,
      url: imageUrlFor(i.storageKey, "thumb"),
      large: imageUrlFor(i.storageKey, "detail"),
      altText: i.altText,
      sortOrder: i.sortOrder,
      width: i.width,
      height: i.height,
    });
    byVariant.set(i.variantId, list);
  }

  return variants.map((v) => ({
    ...v,
    // Un solo salto, sin cadenas (TECHNICAL-SPEC §9.5).
    images: byVariant.get(v.imagesSourceId ?? v.id) ?? [],
  }));
}

export type RestockVariant = {
  id: string;
  /** `null` = variante única. */
  colorName: string | null;
  colorHex: string | null;
  colorHex2: string | null;
  stockTotal: number;
  reservedStock: number;
  /** Puede ser negativo (RF-24). */
  available: number;
};

/**
 * Para el globo de «Reponer», que se lee al abrirlo. Van también las inactivas:
 * cuentan en el total del listado, y sin ellas el globo no sumaría lo de la fila.
 */
export async function restockVariants(
  productId: string,
): Promise<RestockVariant[]> {
  const rows = await db.execute<RestockVariant>(sql`
    SELECT v.id,
           c.name  AS "colorName",
           c.hex_code AS "colorHex",
           c.hex_code_2 AS "colorHex2",
           v.stock_total    AS "stockTotal",
           v.reserved_stock AS "reservedStock",
           (v.stock_total - v.reserved_stock) AS available
      FROM product_variants v
      LEFT JOIN variant_colors c ON c.variant_id = v.id
     WHERE v.product_id = ${productId}
     -- El mismo orden que la ficha: por nombre de color, y la variante única
     -- —sin color— primero, que es la que está sola cuando está.
     ORDER BY c.name NULLS FIRST, v.id`);

  return [...rows];
}

export type ColorOption = {
  id: string;
  name: string;
  hexCode: string;
  isActive: boolean;
};

/**
 * Todos, con su estado: una variante inactiva puede tener un color inactivo, y
 * sin él el selector quedaría en blanco y guardar se lo cambiaría.
 */
export async function colorOptions(): Promise<ColorOption[]> {
  return db.execute<ColorOption>(sql`
    SELECT id, name, hex_code AS "hexCode", is_active AS "isActive"
      FROM colors
     ORDER BY is_active DESC, immutable_unaccent(lower(name))`);
}

export const MIN_WITH_COLOR = 3;

/**
 * El nombre de la categoría si la mayoría de sus otros productos activos, y al
 * menos `MIN_WITH_COLOR`, tienen alguna variante con color; si no, `null`.
 */
export async function colorSoldCategory(
  productId: string,
): Promise<string | null> {
  const [row] = await db.execute<{
    name: string;
    withColor: number;
    total: number;
  }>(sql`
    SELECT c.name AS name,
           count(p.id) FILTER (WHERE EXISTS (
             SELECT 1 FROM product_variants v
              WHERE v.product_id = p.id AND v.is_active
                AND v.color_id IS NOT NULL))::int AS "withColor",
           count(p.id)::int AS total
      FROM products yo
      JOIN categories c ON c.id = yo.category_id
      LEFT JOIN products p
        ON p.category_id = yo.category_id AND p.is_active AND p.id <> yo.id
       AND EXISTS (SELECT 1 FROM product_variants v
                    WHERE v.product_id = p.id AND v.is_active)
     WHERE yo.id = ${productId}
     GROUP BY c.name`);

  if (!row) return null;
  return row.withColor >= MIN_WITH_COLOR && row.withColor * 2 > row.total
    ? row.name
    : null;
}
