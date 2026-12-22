import "server-only";

import { sql, type SQL } from "drizzle-orm";

import { db } from "@/db";
import type { CardProduct } from "@/components/shop/product-card";
import {
  asCategoryFilter,
  EMPTY_SHOP_FILTERS,
  PAGE_SIZE,
  type ShopFilters,
} from "@/modules/catalog/products/shop-filters";

// No filtra por `b.is_active` ni `c.is_active` a propósito: RN-11b garantiza
// que un producto activo no tiene marca, categoría ni color inactivos.

/** Buscar «50%» no puede traer todo. */
function escapeWildcards(term: string): string {
  return term.replace(/[\\%_]/g, "\\$&");
}

/** Calibrado en TECHNICAL-SPEC §10.1. */
const SIMILARITY_THRESHOLD = 0.4;

function normalizedTerm(q: string): SQL {
  return sql`immutable_unaccent(lower(${q}))`;
}

const BRAND_AND_NAME = sql`immutable_unaccent(lower(b.name || ' ' || p.name))`;

function similarity(q: string): SQL {
  return sql`strict_word_similarity(${normalizedTerm(q)}, ${BRAND_AND_NAME})`;
}

/** Subconsulta y no JOIN: así sirve en todo FROM que tenga `p`. */
const CATEGORY_NAME = sql`(SELECT cs.name FROM categories cs WHERE cs.id = p.category_id)`;

function likeTerm(q: string): SQL {
  return sql`'%' || ${normalizedTerm(escapeWildcards(q))} || '%'`;
}

function inNameOrBrand(q: string): SQL {
  const term = likeTerm(q);
  return sql`(
       immutable_unaccent(lower(p.name))             ILIKE ${term}
    OR immutable_unaccent(lower(b.name))             ILIKE ${term}
  )`;
}

function inSkuOrCategory(q: string): SQL {
  const term = likeTerm(q);
  return sql`(
       immutable_unaccent(lower(p.sku))              ILIKE ${term}
    OR immutable_unaccent(lower(${CATEGORY_NAME}))   ILIKE ${term}
  )`;
}

function inDescription(q: string): SQL {
  return sql`immutable_unaccent(lower(p.description_text)) ILIKE ${likeTerm(q)}`;
}

function containsTerm(q: string): SQL {
  return sql`(${inNameOrBrand(q)} OR ${inSkuOrCategory(q)} OR ${inDescription(q)})`;
}

/**
 * El umbral va en la comparación y no en `pg_trgm.*_threshold`: esa variable
 * es por sesión, y con el pool habría que fijarla en cada consulta.
 */
function searchCondition(q: string): SQL {
  return sql`(${containsTerm(q)} OR ${similarity(q)} >= ${SIMILARITY_THRESHOLD})`;
}

/** Con los valores como parámetros: nunca `sql.raw`, aunque ya estén validados. */
export function inList(column: SQL, ids: readonly string[]): SQL {
  return sql`${column} IN (${sql.join(
    ids.map((id) => sql`${id}::uuid`),
    sql`, `,
  )})`;
}

function inSlugs(column: SQL, slugs: readonly string[]): SQL {
  return sql`${column} IN (${sql.join(
    slugs.map((slug) => sql`${slug}`),
    sql`, `,
  )})`;
}

function conditions(f: ShopFilters): SQL {
  const parts: SQL[] = [sql`p.is_active`];

  if (f.q) parts.push(searchCondition(f.q));

  // Dentro de un grupo las opciones se suman (O); entre grupos se cruzan (Y).
  const categories = f.section ? [f.section] : f.category;
  if (categories.length) {
    parts.push(sql`p.category_id IN (
      SELECT id FROM categories WHERE ${inSlugs(sql`slug`, categories)})`);
  }
  if (f.brand.length) parts.push(inSlugs(sql`b.slug`, f.brand));

  // EXISTS y no JOIN: con el JOIN, un producto saldría una vez por variante.
  if (f.color.length) {
    parts.push(sql`EXISTS (
      SELECT 1 FROM product_variants v
       WHERE v.product_id = p.id AND v.is_active
         AND EXISTS (
           SELECT 1 FROM colors co
            WHERE co.id IN (v.color_id, v.secondary_color_id)
              AND ${inSlugs(sql`co.slug`, f.color)})
    )`);
  }

  // Sobre el precio final, no sobre `price` (RF-02).
  if (f.minPrice !== null) parts.push(sql`p.final_price >= ${f.minPrice}`);
  if (f.maxPrice !== null) parts.push(sql`p.final_price <= ${f.maxPrice}`);

  if (f.onSale) parts.push(sql`p.discount > 0`);

  return sql.join(parts, sql` AND `);
}

const SORT_SQL: Record<ShopFilters["sort"], SQL> = {
  relevancia: sql`p.is_featured DESC, immutable_unaccent(lower(p.name))`,
  "precio-asc": sql`p.final_price ASC`,
  "precio-desc": sql`p.final_price DESC`,
  nombre: sql`immutable_unaccent(lower(p.name))`,
  novedades: sql`p.created_at DESC`,
};

/**
 * Con búsqueda y orden por omisión, por niveles según dónde está el término
 * (§10.1). La descripción va última: nombra accesorios y compatibilidades.
 */
function orderSql(f: ShopFilters): SQL {
  if (!f.q || f.sort !== "relevancia") return SORT_SQL[f.sort];
  const prefix = sql`${normalizedTerm(escapeWildcards(f.q))} || '%'`;
  return sql`CASE WHEN immutable_unaccent(lower(p.name)) ILIKE ${prefix}
                    OR ${BRAND_AND_NAME} ILIKE ${prefix} THEN 5
                  WHEN ${BRAND_AND_NAME} ILIKE ${likeTerm(f.q)} THEN 4
                  WHEN ${inSkuOrCategory(f.q)} THEN 3
                  WHEN ${similarity(f.q)} >= ${SIMILARITY_THRESHOLD}
                    THEN 1 + ${similarity(f.q)}
                  ELSE 1 END DESC, ${SORT_SQL.relevancia}`;
}

/**
 * Para toda pantalla que dibuje la tarjeta, así no muestra otra portada u otro
 * stock. Los dos fragmentos esperan `p` (products) y `b` (brands) en el FROM.
 */
export const CARD_COLUMNS = sql`
  p.id,
  p.slug,
  p.name            AS name,
  b.name            AS brand,
  p.price           AS price,
  p.discount        AS discount,
  p.final_price     AS "finalPrice",
  img.storage_key   AS "imageKey",
  img.color,
  cols.lista        AS colors,
  st.disponible     AS available`;

export const CARD_JOINS = sql`
  -- El stock que se puede vender: total menos lo comprometido por
  -- órdenes activas (§8.1). Se suma sobre las variantes ACTIVAS, porque
  -- una desactivada no se ofrece aunque tenga unidades.
  LEFT JOIN LATERAL (
    SELECT coalesce(sum(v.stock_total - v.reserved_stock), 0)::int AS disponible
      FROM product_variants v
     WHERE v.product_id = p.id AND v.is_active
  ) st ON true

  -- La foto de portada: la primera de la primera variante que tenga.
  -- El coalesce(images_source_id, id) es §9.5: una variante puede
  -- mostrar las fotos de otra, y sin esto una que reutiliza saldría sin
  -- imagen aunque en la ficha se vea perfecta.
  --
  -- El ORDEN es el MISMO que el del selector de color de la ficha
  -- (ficha.ts): sort_order de la variante y después el nombre del color.
  -- Desempataba por v.id, que es un UUID al azar, así que la tarjeta
  -- podía mostrar el teclado negro y la ficha abrir en el blanco. Eso no
  -- se veía hasta que existió la ficha, y es de las cosas que nadie
  -- reporta como error: se siente como que el sitio cambió de producto.
  LEFT JOIN LATERAL (
    SELECT i.storage_key, co.name AS color
      FROM product_variants v
      LEFT JOIN variant_colors co ON co.variant_id = v.id
      JOIN variant_images i
        ON i.variant_id = coalesce(v.images_source_id, v.id)
     WHERE v.product_id = p.id AND v.is_active
     ORDER BY v.sort_order, co.name NULLS LAST, i.sort_order
     LIMIT 1
  ) img ON true

  -- Los puntos de color de la tarjeta (§6.1). DISTINCT en el
  -- subselect y no en el agregado: dos variantes negras del mismo
  -- producto pintarían dos puntos negros idénticos.
  LEFT JOIN LATERAL (
    SELECT coalesce(
             json_agg(
               json_build_object('name', c.nombre, 'hex', c.hex,
                                 'hex2', c.hex2)
               ORDER BY c.nombre
             ),
             '[]'::json
           ) AS lista
      FROM (
        SELECT DISTINCT co.name AS nombre, co.hex_code AS hex,
               co.hex_code_2 AS hex2
          FROM product_variants v
          JOIN variant_colors co ON co.variant_id = v.id
         WHERE v.product_id = p.id AND v.is_active
      ) c
  ) cols ON true`;

export type CardRow = {
  id: string;
  slug: string;
  name: string;
  brand: string;
  price: string;
  discount: string;
  finalPrice: string;
  imageKey: string | null;
  color: string | null;
  colors: { name: string; hex: string; hex2: string | null }[] | null;
  available: number;
};

export function toCard(r: CardRow): CardProduct {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    brand: r.brand,
    price: r.price,
    discount: r.discount,
    finalPrice: r.finalPrice,
    imageKey: r.imageKey,
    color: r.color,
    colors: r.colors ?? [],
    available: r.available,
  };
}

type CatalogPage = {
  products: CardProduct[];
  total: number;
  /** En la tienda o en la categoría de la página. */
  unfilteredTotal: number;
};

/** `unfilteredTotal` separa «todavía no hay productos» de «sin resultados». */
export async function readCatalogPageProducts(
  f: ShopFilters,
): Promise<CatalogPage> {
  const where = conditions(f);
  const from = (f.page - 1) * PAGE_SIZE;

  const [rows, [countRow], [allCount]] = await Promise.all([
    db.execute<CardRow>(sql`
      SELECT ${CARD_COLUMNS}
        FROM products p
        JOIN brands b ON b.id = p.brand_id
        ${CARD_JOINS}
       WHERE ${where}
       ORDER BY ${orderSql(f)}, p.id
       LIMIT ${PAGE_SIZE} OFFSET ${from}`),

    db.execute<{ n: number }>(sql`
      SELECT count(*)::int AS n
        FROM products p
        JOIN brands b ON b.id = p.brand_id
       WHERE ${where}`),

    db.execute<{ n: number }>(sql`
      SELECT count(*)::int AS n FROM products p
       WHERE p.is_active ${
         f.section
           ? sql`AND p.category_id IN (SELECT id FROM categories WHERE slug = ${f.section})`
           : sql``
       }`),
  ]);

  return {
    products: rows.map(toCard),
    total: countRow.n,
    unfilteredTotal: allCount.n,
  };
}

export type FilterOption = { slug: string; name: string; count: number };

export type ColorOption = FilterOption & { hex: string };

/**
 * Cada grupo se calcula con los filtros de los otros grupos (DESIGN-REFERENCE
 * §7.2). Lo elegido sale siempre, aunque quede en cero, para poder sacarlo.
 * El orden es por productos activos en toda la tienda, para que no salte.
 */
export async function readFilterOptions(
  filters: ShopFilters = EMPTY_SHOP_FILTERS,
): Promise<{
  categories: FilterOption[];
  brands: FilterOption[];
  colors: ColorOption[];
  prices: { min: number; max: number } | null;
  /** Con los demás filtros. Con cero, la casilla llevaría a un vacío. */
  onSaleCount: number;
}> {
  const f = asCategoryFilter(filters);

  const matchingSql = (withoutGroup: Partial<ShopFilters>) => sql`
    SELECT p.id, p.category_id, p.brand_id, p.final_price
      FROM products p
      JOIN brands b ON b.id = p.brand_id
     WHERE ${conditions({ ...f, ...withoutGroup })}`;

  const selectedSql = (column: SQL, slugs: readonly string[]) =>
    slugs.length ? inSlugs(column, slugs) : sql`false`;

  const [categories, brands, colors, [prices], [onSale]] = await Promise.all([
    db.execute<FilterOption>(sql`
      WITH x AS (${matchingSql({ category: [] })})
      SELECT c.slug, c.name AS name, count(x.id)::int AS count
        FROM categories c
        LEFT JOIN x ON x.category_id = c.id
       GROUP BY c.id
      HAVING count(x.id) > 0 OR ${selectedSql(sql`c.slug`, f.category)}
       ORDER BY c.is_featured DESC,
                (SELECT count(*) FROM products t
                  WHERE t.category_id = c.id AND t.is_active) DESC,
                immutable_unaccent(lower(c.name))`),

    db.execute<FilterOption>(sql`
      WITH x AS (${matchingSql({ brand: [] })})
      SELECT b.slug, b.name AS name, count(x.id)::int AS count
        FROM brands b
        LEFT JOIN x ON x.brand_id = b.id
       GROUP BY b.id
      HAVING count(x.id) > 0 OR ${selectedSql(sql`b.slug`, f.brand)}
       ORDER BY (SELECT count(*) FROM products t
                  WHERE t.brand_id = b.id AND t.is_active) DESC,
                immutable_unaccent(lower(b.name))`),

    // DISTINCT: un producto con dos variantes negras se contaría dos veces.
    // Una variante de dos colores suma en los dos.
    db.execute<ColorOption>(sql`
      WITH x AS (${matchingSql({ color: [] })})
      SELECT co.slug,
             co.name     AS name,
             co.hex_code AS hex,
             count(DISTINCT x.id)::int AS count
        FROM colors co
        LEFT JOIN product_variants v
          ON co.id IN (v.color_id, v.secondary_color_id) AND v.is_active
        LEFT JOIN x ON x.id = v.product_id
       GROUP BY co.id
      HAVING count(x.id) > 0 OR ${selectedSql(sql`co.slug`, f.color)}
       ORDER BY (SELECT count(DISTINCT t.id)
                   FROM products t
                   JOIN product_variants tv
                     ON tv.product_id = t.id AND tv.is_active
                  WHERE t.is_active
                    AND co.id IN (tv.color_id, tv.secondary_color_id)) DESC,
                immutable_unaccent(lower(co.name))`),

    // Redondeado hacia afuera para que las puntas queden adentro.
    db.execute<{ min: number | null; max: number | null }>(sql`
      WITH x AS (${matchingSql({ minPrice: null, maxPrice: null })})
      SELECT floor(min(final_price))::int AS min,
             ceil(max(final_price))::int  AS max
        FROM x`),

    db.execute<{ n: number }>(sql`
      SELECT count(*)::int AS n
        FROM products p
        JOIN brands b ON b.id = p.brand_id
       WHERE ${conditions({ ...f, onSale: true })}`),
  ]);

  return {
    categories: [...categories],
    brands: [...brands],
    colors: [...colors],
    prices:
      prices &&
      prices.min !== null &&
      prices.max !== null &&
      prices.max > prices.min
        ? { min: prices.min, max: prices.max }
        : null,
    onSaleCount: onSale.n,
  };
}
