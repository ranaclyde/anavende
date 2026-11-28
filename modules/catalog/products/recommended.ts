import "server-only";

import { sql, type SQL } from "drizzle-orm";

import { db } from "@/db";
import type { ProductoEnTarjeta } from "@/components/shop/tarjeta-producto";
import {
  toCard,
  CARD_COLUMNS,
  inList,
  CARD_JOINS,
  type CardRow,
} from "@/modules/catalog/products/shop";

// RF-32 y TECHNICAL-SPEC §11.2. Cada bloque es una sola consulta: la cascada
// es un orden (nivel), no una serie de consultas. El stock manda sobre el
// nivel: un agotado del nivel 1 no le gana a uno con stock del 2.

export const PER_BLOCK = 4;

export const MAX_PER_BLOCK = 8;

export type RelatedCategory = { id: string; slug: string; name: string };

export type Complements = {
  products: ProductoEnTarjeta[];
  /** Las relacionadas activas, para «Ver todo». Vacío si no hay ninguna. */
  categories: RelatedCategory[];
};

export type Recommended = {
  complements: Complements;
  similar: ProductoEnTarjeta[];
};

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Executor = Tx | typeof db;

type RecommendedRow = CardRow & {
  level: number;
  group: string | null;
};

/**
 * `base` son las tablas del `WITH` y tiene que definir `fuera`. `candidatos`
 * trae `id`, `nivel`, `grupo`, `prioridad` y `solo_con_stock`.
 *
 * El `row_number()` es la vuelta dentro del `grupo`: ordenar por ella antes
 * que por prioridad reparte el bloque entre las relacionadas.
 */
function recommend(
  executor: Executor,
  base: SQL,
  candidates: SQL,
  quota: number,
) {
  return executor.execute<RecommendedRow>(sql`
    WITH ${base}
    SELECT ${CARD_COLUMNS},
           x.nivel AS level,
           x.grupo AS "group"
      FROM (${candidates}) x
      JOIN products p ON p.id = x.id
      JOIN brands b   ON b.id = p.brand_id
      ${CARD_JOINS}
     WHERE p.is_active
       AND p.id NOT IN (SELECT id FROM fuera)
       AND (NOT x.solo_con_stock OR st.disponible > 0)
     ORDER BY st.disponible > 0 DESC,
              x.nivel,
              row_number() OVER (
                PARTITION BY x.nivel, x.grupo
                ORDER BY st.disponible > 0 DESC, p.is_featured DESC,
                         p.created_at DESC, p.id
              ),
              x.prioridad,
              p.is_featured DESC, p.created_at DESC, p.id
     LIMIT ${quota}`);
}

/**
 * La base tiene que definir además `relacionadas` (`category_id`, `prioridad`)
 * y `propias` (`id`). Los destacados del nivel 2 son de otra categoría: uno de
 * la misma es una alternativa, no un complemento.
 */
async function complements(
  executor: Executor,
  base: SQL,
): Promise<Complements> {
  const [rows, categories] = await Promise.all([
    recommend(
      executor,
      base,
      sql`
        SELECT p.id,
               CASE WHEN r.category_id IS NOT NULL THEN 1 ELSE 2 END AS nivel,
               r.category_id AS grupo,
               coalesce(r.prioridad, 0) AS prioridad,
               r.category_id IS NULL AS solo_con_stock
          FROM products p
          LEFT JOIN relacionadas r ON r.category_id = p.category_id
         WHERE r.category_id IS NOT NULL
            OR (p.is_featured AND p.category_id NOT IN (SELECT id FROM propias))`,
      MAX_PER_BLOCK,
    ),
    executor.execute<RelatedCategory>(sql`
      WITH ${base}
      SELECT c.id, c.slug, c.name AS name
        FROM relacionadas r
        JOIN categories c ON c.id = r.category_id
       WHERE c.is_active
       ORDER BY r.prioridad, immutable_unaccent(lower(c.name))`),
  ]);

  // Una por relacionada que aportó algo, entre cuatro y ocho.
  const contributing = new Set(
    rows.flatMap((f) => (f.level === 1 && f.group ? [f.group] : [])),
  ).size;
  const quota = Math.min(MAX_PER_BLOCK, Math.max(PER_BLOCK, contributing));

  return {
    products: rows.slice(0, quota).map(toCard),
    categories: [...categories],
  };
}

function fromProduct(productId: string): SQL {
  return sql`
    a AS (
      SELECT id, category_id, brand_id, final_price
        FROM products
       WHERE id = ${productId}
    ),
    fuera AS (SELECT id FROM a),
    propias AS (SELECT category_id AS id FROM a),
    relacionadas AS (
      SELECT cr.related_category_id AS category_id,
             cr.sort_order AS prioridad
        FROM category_relations cr
        JOIN a ON a.category_id = cr.category_id
    )`;
}

const SIMILAR = sql`
  SELECT p.id,
         CASE
           WHEN p.category_id = a.category_id
            AND p.final_price BETWEEN a.final_price * 0.7
                                  AND a.final_price * 1.3 THEN 1
           WHEN p.category_id = a.category_id               THEN 2
           ELSE 3
         END AS nivel,
         NULL::uuid AS grupo,
         0 AS prioridad,
         false AS solo_con_stock
    FROM a
    JOIN products p
      ON p.category_id = a.category_id
      OR p.brand_id = a.brand_id`;

export async function readRecommended(
  productId: string,
  executor: Executor = db,
): Promise<Recommended> {
  const base = fromProduct(productId);
  const [topBlock, similar] = await Promise.all([
    complements(executor, base),
    // De más, para que después de sacar los repetidos queden cuatro si los hay.
    recommend(executor, base, SIMILAR, MAX_PER_BLOCK + PER_BLOCK),
  ]);

  // Un producto no sale dos veces en la pantalla; el bloque de arriba se lo queda.
  const alreadyShown = new Set(topBlock.products.map((p) => p.id));

  return {
    complements: topBlock,
    similar: similar
      .filter((p) => !alreadyShown.has(p.id))
      .slice(0, PER_BLOCK)
      .map(toCard),
  };
}

/**
 * «Completá tu setup». Excluye las categorías que ya están en el carrito, en
 * todos los niveles. Hay que pasarle todas las variantes del carrito, también
 * las que ya no se venden: siguen a la vista en «Ya no disponible».
 */
export async function readCompleteYourSetup(
  variants: readonly string[],
  executor: Executor = db,
): Promise<Complements> {
  if (variants.length === 0) return { products: [], categories: [] };

  return complements(
    executor,
    sql`
      carrito AS (
        SELECT DISTINCT p.id, p.category_id
          FROM product_variants v
          JOIN products p ON p.id = v.product_id
         WHERE ${inList(sql`v.id`, variants)}
      ),
      fuera AS (SELECT id FROM carrito),
      propias AS (SELECT DISTINCT category_id AS id FROM carrito),
      relacionadas AS (
        SELECT cr.related_category_id AS category_id,
               min(cr.sort_order) AS prioridad
          FROM category_relations cr
         WHERE cr.category_id IN (SELECT id FROM propias)
           AND cr.related_category_id NOT IN (SELECT id FROM propias)
         GROUP BY cr.related_category_id
      )`,
  );
}
