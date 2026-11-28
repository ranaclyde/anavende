import "server-only";

import { sql } from "drizzle-orm";
import { cache } from "react";

import { db } from "@/db";
import type { ShopCategory } from "@/modules/catalog/products/categories";
import { logoUrlFor } from "@/modules/media/upload";

/**
 * Solo las que tienen algún producto activo. La cantidad cuenta activos con o
 * sin stock, que es lo que muestra el catálogo al filtrar (RN-05).
 */
export async function readShopCategories(): Promise<ShopCategory[]> {
  const rows = await db.execute<{
    id: string;
    slug: string;
    name: string;
    quantity: number;
    isFeatured: boolean;
    imageKey: string | null;
  }>(sql`
    SELECT c.id,
           c.slug,
           c.name        AS name,
           c.is_featured AS "isFeatured",
           c.image_key   AS "imageKey",
           (SELECT count(*)::int
              FROM products p
             WHERE p.category_id = c.id AND p.is_active) AS quantity
      FROM categories c
     WHERE c.is_active
       AND EXISTS (SELECT 1 FROM products p
                    WHERE p.category_id = c.id AND p.is_active)
     ORDER BY immutable_unaccent(lower(c.name)), c.id`);

  return rows.map(({ imageKey, ...category }) => ({
    ...category,
    thumbnailUrl: logoUrlFor(imageKey, "thumb"),
    imageUrl: logoUrlFor(imageKey, "card"),
  }));
}

export type CategoryPage = {
  slug: string;
  name: string;
  /** El texto que escribió la vendedora; `null` si no escribió nada. */
  text: string | null;
};

/**
 * `null` si está inactiva. Una activa sin productos sí tiene página: el enlace
 * pudo haberse compartido antes. Con `cache` porque la piden `generateMetadata`
 * y la página en el mismo pedido.
 */
export const readCategoryPage = cache(
  async (slug: string): Promise<CategoryPage | null> => {
    const [row] = await db.execute<CategoryPage>(sql`
      SELECT slug, name AS name, description AS text
        FROM categories
       WHERE slug = ${slug} AND is_active
       LIMIT 1`);
    return row ?? null;
  },
);
