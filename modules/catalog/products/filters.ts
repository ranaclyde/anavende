// No es `server-only`: la consulta lee los filtros de la URL y la barra los
// escribe, con los mismos nombres y valores.

import {
  pageParam as readPage,
  paramText,
  oneOf,
  type SearchParamsRecord,
} from "@/lib/url-filters";

export type { SearchParamsRecord };

export const SORTS = [
  // El que queda cuando no hay nada en la URL.
  { value: "destacados", label: "Destacados primero" },
  { value: "nombre", label: "Nombre" },
  { value: "precio", label: "Precio" },
  { value: "stock", label: "Stock disponible" },
  { value: "fecha", label: "Fecha de carga" },
] as const;

export type ProductSort = (typeof SORTS)[number]["value"];

/** Las solapas. El tablero enlaza a `?estado=…`: no renombrar el parámetro. */
export const STATUSES = [
  { value: "todos", label: "Todos" },
  { value: "activos", label: "Activos" },
  { value: "inactivos", label: "Inactivos" },
] as const;

export type ProductStatusFilter = (typeof STATUSES)[number]["value"];

export const STOCK_FILTERS = [
  { value: "todos", label: "Cualquier stock" },
  { value: "sin", label: "Sin stock" },
  // Sin stock más lo que está por debajo del umbral. El tablero enlaza acá.
  { value: "reponer", label: "Para reponer" },
] as const;

export type StockFilter = (typeof STOCK_FILTERS)[number]["value"];

export type SortDirection = "asc" | "desc";

export type ProductFilters = {
  q: string;
  /** `""` = todas. */
  category: string;
  /** `""` = todas. */
  brand: string;
  status: ProductStatusFilter;
  stock: StockFilter;
  sort: ProductSort;
  dir: SortDirection;
  page: number;
};

/** Hacia dónde ordena cada criterio cuando la URL no lo dice. */
export const NATURAL_DIRECTION: Record<ProductSort, SortDirection> = {
  destacados: "desc",
  nombre: "asc",
  precio: "asc",
  stock: "asc",
  fecha: "desc",
};

export const EMPTY_FILTERS: ProductFilters = {
  q: "",
  category: "",
  brand: "",
  status: "todos",
  stock: "todos",
  sort: "destacados",
  dir: NATURAL_DIRECTION.destacados,
  page: 1,
};

export const PAGE_SIZE = 40;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Nunca falla: un valor que no reconoce queda en el de siempre. Los UUID se
 * validan antes de la consulta: `?marca=hola` haría fallar a Postgres.
 */
export function readFilters(params: SearchParamsRecord): ProductFilters {
  const sort = oneOf(params.orden, SORTS, EMPTY_FILTERS.sort);
  const category = paramText(params.categoria);
  const brand = paramText(params.marca);
  const dir = paramText(params.dir);

  return {
    q: paramText(params.q),
    category: UUID.test(category) ? category : "",
    brand: UUID.test(brand) ? brand : "",
    status: oneOf(params.estado, STATUSES, EMPTY_FILTERS.status),
    stock: oneOf(params.stock, STOCK_FILTERS, EMPTY_FILTERS.stock),
    sort,
    dir: dir === "asc" || dir === "desc" ? dir : NATURAL_DIRECTION[sort],
    page: readPage(params.pagina),
  };
}

/** Lo que coincide con el valor de siempre no se escribe. */
export function filtersUrl(
  filters: ProductFilters,
  base = "/admin/productos",
): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.category) params.set("categoria", filters.category);
  if (filters.brand) params.set("marca", filters.brand);
  if (filters.status !== "todos") params.set("estado", filters.status);
  if (filters.stock !== "todos") params.set("stock", filters.stock);
  if (filters.sort !== "destacados") params.set("orden", filters.sort);
  if (filters.dir !== NATURAL_DIRECTION[filters.sort]) {
    params.set("dir", filters.dir);
  }
  if (filters.page > 1) params.set("pagina", String(filters.page));

  const query = params.toString();
  return query ? `${base}?${query}` : base;
}

/**
 * Si ya es el orden vigente, lo invierte; si no, arranca por su dirección
 * natural. Vuelve a la primera página.
 */
export function sortUrl(filters: ProductFilters, sort: ProductSort): string {
  const dir: SortDirection =
    filters.sort === sort
      ? filters.dir === "asc"
        ? "desc"
        : "asc"
      : NATURAL_DIRECTION[sort];

  return filtersUrl({ ...filters, sort, dir, page: 1 });
}

/** Búsqueda o filtros; el orden y la solapa no cuentan. */
export function hasFilters(filters: ProductFilters): boolean {
  return (
    filters.q !== "" ||
    filters.category !== "" ||
    filters.brand !== "" ||
    filters.stock !== "todos"
  );
}

/** Conserva el orden y la solapa. */
export function withoutFilters(filters: ProductFilters): ProductFilters {
  return {
    ...EMPTY_FILTERS,
    status: filters.status,
    sort: filters.sort,
    dir: filters.dir,
  };
}
