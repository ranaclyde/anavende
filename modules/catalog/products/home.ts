import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { argentinaDayNumber } from "@/lib/scenes";
import { dailyPick } from "@/lib/daily-pick";
import type { ProductoEnTarjeta } from "@/components/shop/tarjeta-producto";
import { logoUrlFor } from "@/modules/media/upload";
import {
  toCard,
  CARD_COLUMNS,
  inList,
  CARD_JOINS,
  type CardRow,
} from "@/modules/catalog/products/shop";

// Las tarjetas usan los mismos fragmentos que el catálogo, para que un producto
// no muestre otra portada u otro stock según la pantalla.

export const HOME_CATEGORIES = 7;

/** Una fila de la grilla de escritorio. Si no llena, no se rellena. */
export const PER_SECTION = 4;

const PER_CATEGORY = PER_SECTION;

export const MORE_CATEGORIES = 8;

export type HomeCategory = {
  id: string;
  slug: string;
  name: string;
  products: ProductoEnTarjeta[];
};

export const HERO_CATEGORIES = 6;

export type HeroCategory = {
  id: string;
  slug: string;
  name: string;
  imageUrl: string | null;
  quantity: number;
};

export type HomePaymentMethod = {
  id: string;
  name: string;
  logoUrl: string;
};

export type CategoryCard = {
  id: string;
  slug: string;
  name: string;
  imageUrl: string | null;
};

export type HomeData = {
  /** Son los chips y las secciones. */
  featured: HomeCategory[];
  featuredProducts: ProductoEnTarjeta[];
  onSale: ProductoEnTarjeta[];
  moreCategories: CategoryCard[];
  /** Sorteadas por día entre todas las que tienen productos. */
  hero: HeroCategory[];
  paymentMethods: HomePaymentMethod[];
};

export async function readHome(): Promise<HomeData> {
  // Primero: de sus ids dependen otras consultas. El resto va en paralelo.
  const featured = await db.execute<{
    id: string;
    slug: string;
    name: string;
  }>(sql`
    SELECT id, slug, name AS name
      FROM categories
     WHERE is_active AND is_featured
     ORDER BY immutable_unaccent(lower(name))
     LIMIT ${HOME_CATEGORIES}`);

  const ids = featured.map((c) => c.id);

  const [
    byCategory,
    featuredProducts,
    onSale,
    moreCategories,
    paymentMethods,
    withActiveProducts,
  ] = await Promise.all([
    productsByCategory(ids),

    // Lo último cargado primero, para que lo nuevo suba solo.
    db.execute<CardRow>(sql`
        SELECT ${CARD_COLUMNS}
          FROM products p
          JOIN brands b ON b.id = p.brand_id
          ${CARD_JOINS}
         WHERE p.is_active AND p.is_featured
         ORDER BY p.created_at DESC, p.id
         LIMIT ${PER_SECTION}`),

    db.execute<CardRow>(sql`
        SELECT ${CARD_COLUMNS}
          FROM products p
          JOIN brands b ON b.id = p.brand_id
          ${CARD_JOINS}
         WHERE p.is_active AND p.discount > 0
         ORDER BY p.discount DESC, p.id
         LIMIT ${PER_SECTION}`),

    // Las que no están arriba y tienen algún producto activo.
    db.execute<{
      id: string;
      slug: string;
      name: string;
      imageKey: string | null;
    }>(sql`
        SELECT c.id, c.slug, c.name AS name, c.image_key AS "imageKey"
          FROM categories c
         WHERE c.is_active
           ${ids.length ? sql`AND NOT ${inList(sql`c.id`, ids)}` : sql``}
           AND EXISTS (SELECT 1 FROM products p
                        WHERE p.category_id = c.id AND p.is_active)
         ORDER BY immutable_unaccent(lower(c.name))
         LIMIT ${MORE_CATEGORIES}`),

    // Solo los que tienen logo: un nombre suelto se lee como imagen rota.
    db.execute<{ id: string; name: string; logoKey: string }>(sql`
        SELECT id, name AS name, logo_key AS "logoKey"
          FROM payment_methods
         WHERE is_active AND logo_key IS NOT NULL
         ORDER BY sort_order, immutable_unaccent(lower(name))`),

    // El hero: todas las que tienen algo activo; el sorteo se hace abajo.
    db.execute<{
      id: string;
      slug: string;
      name: string;
      imageKey: string | null;
      quantity: number;
    }>(sql`
      SELECT c.id, c.slug, c.name AS name, c.image_key AS "imageKey",
             count(p.id)::int AS quantity
        FROM categories c
        JOIN products p ON p.category_id = c.id AND p.is_active
       WHERE c.is_active
       GROUP BY c.id`),
  ]);

  const withProducts = featured.map((c) => ({
    ...c,
    rows: byCategory.get(c.id) ?? [],
  }));

  return {
    featured: withProducts.map(({ rows, ...c }) => ({
      ...c,
      products: rows.slice(0, PER_SECTION).map(toCard),
    })),

    featuredProducts: featuredProducts.map(toCard),
    onSale: onSale.map(toCard),
    moreCategories: moreCategories.map(({ imageKey, ...category }) => ({
      ...category,
      imageUrl: logoUrlFor(imageKey, "card"),
    })),
    hero: dailyPick(
      withActiveProducts,
      HERO_CATEGORIES,
      argentinaDayNumber(),
    ).map(({ imageKey, ...category }) => ({
      ...category,
      imageUrl: logoUrlFor(imageKey, "card"),
    })),
    paymentMethods: paymentMethods.flatMap(({ logoKey, ...methodName }) => {
      const logoUrl = logoUrlFor(logoKey, "thumb");
      return logoUrl ? [{ ...methodName, logoUrl }] : [];
    }),
  };
}

/** Una sola consulta para todas, en el mismo orden público del catálogo. */
async function productsByCategory(
  ids: readonly string[],
): Promise<Map<string, CardRow[]>> {
  const byCategory = new Map<string, CardRow[]>();
  if (ids.length === 0) return byCategory;

  const rows = await db.execute<CardRow & { categoryId: string }>(sql`
    SELECT * FROM (
      SELECT ${CARD_COLUMNS},
             p.category_id AS "categoryId",
             row_number() OVER (
               PARTITION BY p.category_id
               ORDER BY p.is_featured DESC,
                        immutable_unaccent(lower(p.name)), p.id
             ) AS n
        FROM products p
        JOIN brands b ON b.id = p.brand_id
        ${CARD_JOINS}
       WHERE p.is_active AND ${inList(sql`p.category_id`, ids)}
    ) x
     WHERE x.n <= ${PER_CATEGORY}
     -- El ORDER BY de afuera no es decorativo: sin él, Postgres devuelve las
     -- filas de la subconsulta en el orden que le conviene, y lo que la home
     -- llama «los primeros cuatro» pasa a ser «cuatro cualesquiera».
     ORDER BY x."categoryId", x.n`);

  for (const row of rows) {
    const list = byCategory.get(row.categoryId) ?? [];
    list.push(row);
    byCategory.set(row.categoryId, list);
  }
  return byCategory;
}
