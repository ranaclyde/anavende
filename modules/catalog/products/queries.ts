import "server-only";

import { sql, type SQL } from "drizzle-orm";

import { db } from "@/db";
import {
  PAGE_SIZE,
  type ProductStatusFilter,
  type ProductFilters,
} from "@/modules/catalog/products/filters";

export type ListedProduct = {
  id: string;
  name: string;
  slug: string;
  brandName: string;
  categoryName: string;
  price: string;
  discount: string;
  finalPrice: string;
  isFeatured: boolean;
  isActive: boolean;
  /** `0` mientras el producto no tenga variantes. */
  stockTotal: number;
  reserved: number;
  available: number;
  variants: number;
  /** Por variante: una en −3 y otra en +10 suman 7 y en el total no se vería. */
  negativeVariants: number;
};

/** Sin esto, buscar «50%» traería todo. */
function escapeWildcards(term: string): string {
  return term.replace(/[\\%_]/g, "\\$&");
}

/**
 * Solo la mitad por subcadena de TECHNICAL-SPEC §10.1, sin trigramas: la
 * vendedora busca algo que sabe que existe, y los parecidos se lo esconden.
 */
function searchCondition(q: string): SQL {
  const term = sql`immutable_unaccent(lower(${escapeWildcards(q)}))`;
  return sql`(
       immutable_unaccent(lower(p.name))             ILIKE '%' || ${term} || '%'
    OR immutable_unaccent(lower(p.sku))              ILIKE '%' || ${term} || '%'
    OR immutable_unaccent(lower(b.name))             ILIKE '%' || ${term} || '%'
    OR immutable_unaccent(lower(c.name))             ILIKE '%' || ${term} || '%'
    OR immutable_unaccent(lower(p.description_text)) ILIKE '%' || ${term} || '%'
  )`;
}

const AVAILABLE = sql`COALESCE(sum(v.stock_total - v.reserved_stock), 0)`;

/**
 * `total` es el de los filtros puestos, no el de la página. Se cuenta por
 * subconsulta porque el filtro de stock está en un `HAVING`.
 */
export async function listProducts(
  filters: ProductFilters,
  lowStockThreshold: number,
): Promise<{ products: ListedProduct[]; total: number }> {
  const conditions: SQL[] = [];
  if (filters.q) conditions.push(searchCondition(filters.q));
  if (filters.category) {
    conditions.push(sql`p.category_id = ${filters.category}::uuid`);
  }
  if (filters.brand) {
    conditions.push(sql`p.brand_id = ${filters.brand}::uuid`);
  }
  if (filters.status !== "todos") {
    conditions.push(
      filters.status === "activos" ? sql`p.is_active` : sql`NOT p.is_active`,
    );
  }
  const where = conditions.length
    ? sql`WHERE ${sql.join(conditions, sql` AND `)}`
    : sql``;

  // En HAVING y no en WHERE: en WHERE se evaluaría variante por variante.
  const having =
    filters.stock === "todos"
      ? sql``
      : filters.stock === "sin"
        ? sql`HAVING ${AVAILABLE} <= 0`
        : sql`HAVING ${AVAILABLE} <= ${lowStockThreshold}`;

  const dir = filters.dir === "asc" ? sql`ASC` : sql`DESC`;
  const byName = sql`immutable_unaccent(lower(p.name))`;
  const sortSql: SQL =
    filters.sort === "nombre"
      ? sql`${byName} ${dir}`
      : filters.sort === "precio"
        ? sql`p.final_price ${dir}`
        : filters.sort === "stock"
          ? sql`${AVAILABLE} ${dir}`
          : filters.sort === "fecha"
            ? sql`p.created_at ${dir}`
            : // Es una bandera, no una escala: ignora la dirección.
              sql`p.is_featured DESC`;

  // El conteo no puede recortar junturas: la búsqueda y el filtro las usan.
  const fromSql = sql`
      FROM products p
      JOIN brands b     ON b.id = p.brand_id
      JOIN categories c ON c.id = p.category_id
      LEFT JOIN product_variants v ON v.product_id = p.id
      ${where}
     GROUP BY p.id, b.name, c.name
      ${having}`;

  const [products, [countRow]] = await Promise.all([
    db.execute<ListedProduct>(sql`
    SELECT p.id, p.name, p.slug,
           b.name AS "brandName",
           c.name AS "categoryName",
           p.price, p.discount,
           p.final_price  AS "finalPrice",
           p.is_featured  AS "isFeatured",
           p.is_active    AS "isActive",
           COALESCE(sum(v.stock_total), 0)::int    AS "stockTotal",
           COALESCE(sum(v.reserved_stock), 0)::int AS reserved,
           ${AVAILABLE}::int                      AS available,
           count(v.id)::int                        AS variants,
           count(v.id) FILTER (WHERE v.stock_total < 0)::int
             AS "negativeVariants"
      ${fromSql}
     -- El nombre desempata siempre, y el id detrás: sin un criterio único,
     -- dos productos del mismo precio pueden cambiar de lugar entre dos
     -- cargas de la misma pantalla. Con paginación deja de ser cosmético: sin
     -- desempate, un producto puede aparecer en dos páginas o en ninguna.
     ORDER BY ${sortSql}, ${byName} ASC, p.id
     LIMIT ${PAGE_SIZE} OFFSET ${(filters.page - 1) * PAGE_SIZE}
  `),
    db.execute<{ total: number }>(sql`
      SELECT count(*)::int AS total FROM (SELECT p.id ${fromSql}) AS t`),
  ]);

  return { products: [...products], total: countRow?.total ?? 0 };
}

/**
 * Sin mirar los filtros, a propósito. `todos` separa «todavía no cargaste
 * ninguno» de «ninguno coincide».
 */
export async function countByStatus(): Promise<
  Record<ProductStatusFilter, number>
> {
  const [row] = await db.execute<Record<ProductStatusFilter, number>>(sql`
    SELECT count(*)::int                                     AS "todos",
           count(*) FILTER (WHERE is_active)::int            AS "activos",
           count(*) FILTER (WHERE NOT is_active)::int        AS "inactivos"
      FROM products`);

  return row ?? { todos: 0, activos: 0, inactivos: 0 };
}

export type EditableProduct = {
  id: string;
  name: string;
  sku: string | null;
  slug: string;
  description: string;
  brandId: string;
  categoryId: string;
  price: string;
  discount: string;
  isFeatured: boolean;
  isActive: boolean;
};

export async function readEditableProduct(
  id: string,
): Promise<EditableProduct | null> {
  const [row] = await db.execute<EditableProduct>(sql`
    SELECT id, name, sku, slug, description,
           brand_id    AS "brandId",
           category_id AS "categoryId",
           price, discount,
           is_featured AS "isFeatured",
           is_active   AS "isActive"
      FROM products WHERE id = ${id}
  `);
  return row ?? null;
}

export type CatalogOption = { id: string; name: string; isActive: boolean };

/**
 * Todas, con su estado: un producto inactivo puede tener marca inactiva, y
 * sin ella el selector quedaría en blanco y guardar se la cambiaría.
 */
export async function productOptions(): Promise<{
  brands: CatalogOption[];
  categories: CatalogOption[];
}> {
  const [brands, categories] = await Promise.all([
    db.execute<CatalogOption>(sql`
      SELECT id, name, is_active AS "isActive" FROM brands
       ORDER BY is_active DESC, immutable_unaccent(lower(name))`),
    db.execute<CatalogOption>(sql`
      SELECT id, name, is_active AS "isActive" FROM categories
       ORDER BY is_active DESC, is_featured DESC, immutable_unaccent(lower(name))`),
  ]);

  return { brands, categories };
}
