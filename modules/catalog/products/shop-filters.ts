// No es `server-only`: la consulta lee la URL y la barra la escribe. Los
// filtros multiselección van repetidos (`?marca=a&marca=b`), no con comas.

export const SHOP_SORTS = [
  { value: "relevancia", label: "Destacados" },
  { value: "precio-asc", label: "Menor precio" },
  { value: "precio-desc", label: "Mayor precio" },
  { value: "nombre", label: "Nombre (A-Z)" },
  { value: "novedades", label: "Más nuevos" },
] as const;

export type ShopSort = (typeof SHOP_SORTS)[number]["value"];

export type ShopFilters = {
  /**
   * El slug de `/categorias/[slug]`; `null` en `/productos`. No es un filtro:
   * no va en la query, no tiene chip ni cuenta, y «Limpiar todo» la conserva.
   */
  section: string | null;
  q: string;
  /** Slugs. Vacío = todas. */
  category: readonly string[];
  /** Slugs. Vacío = todas. */
  brand: readonly string[];
  /** Entra si alguna variante tiene alguno de estos colores (RF-02). */
  color: readonly string[];
  /** Pesos enteros sobre el precio final. `null` = sin tope. */
  minPrice: number | null;
  maxPrice: number | null;
  onSale: boolean;
  sort: ShopSort;
  page: number;
};

export const PAGE_SIZE = 24;

/** Tope contra una URL con `?marca=` repetido cientos de veces. */
export const MAX_PER_FILTER = 20;

/** Lo que entra en `numeric(12,2)`. */
const MAX_PRICE = 9_999_999_999;

export const EMPTY_SHOP_FILTERS: ShopFilters = {
  section: null,
  q: "",
  category: [],
  brand: [],
  color: [],
  minPrice: null,
  maxPrice: null,
  onSale: false,
  sort: "relevancia",
  page: 1,
};

export type SearchParams = Record<string, string | string[] | undefined>;

/**
 * Con la forma de `searchParams` de Next: un parámetro repetido llega como
 * lista. `Object.fromEntries(params.entries())` se queda solo con el último.
 */
export function searchParamsFromUrl(params: URLSearchParams): SearchParams {
  const output: SearchParams = {};
  for (const key of new Set(params.keys())) {
    const values = params.getAll(key);
    output[key] = values.length > 1 ? values : values[0];
  }
  return output;
}

/** La forma que produce `slugify`. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_SLUG_LENGTH = 60;

function firstText(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

/**
 * Los slugs válidos, sin repetidos y con tope. En minúsculas: si no,
 * `?marca=Logitech` quedaría aplicado pero sin chip que lo saque.
 */
function slugList(value: string | string[] | undefined): string[] {
  const rawValues =
    value === undefined ? [] : Array.isArray(value) ? value : [value];
  const seen = new Set<string>();

  for (const raw of rawValues) {
    const slug = raw.trim().toLowerCase();
    if (slug.length <= MAX_SLUG_LENGTH && SLUG.test(slug)) seen.add(slug);
    if (seen.size >= MAX_PER_FILTER) break;
  }

  return [...seen];
}

/** En pesos enteros: el borde no lleva centavos, la comparación sí. */
function pesos(value: string | string[] | undefined): number | null {
  const raw = firstText(value);
  if (raw === "") return null;

  const n = Number.parseInt(raw, 10);
  // Sin el tope, `formatMoney` lanza en el chip y rompe la página.
  if (!Number.isSafeInteger(n) || n < 0 || n > MAX_PRICE) return null;
  return n;
}

/** Nunca falla: un valor que no reconoce queda en el de siempre. */
export function readShopFilters(
  params: SearchParams,
  section: string | null = null,
): ShopFilters {
  const sort = firstText(params.orden);
  const page = Number.parseInt(firstText(params.pagina), 10);

  let minPrice = pesos(params.precioMin);
  let maxPrice = pesos(params.precioMax);
  // Un rango al revés se da vuelta en vez de descartarse.
  if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
    [minPrice, maxPrice] = [maxPrice, minPrice];
  }

  return {
    section,
    q: firstText(params.q),
    // En la página de una categoría, `?categoria=` no se lee.
    category: section ? [] : slugList(params.categoria),
    brand: slugList(params.marca),
    color: slugList(params.color),
    minPrice,
    maxPrice,
    onSale: firstText(params.oferta) === "1",
    sort: SHOP_SORTS.some((o) => o.value === sort)
      ? (sort as ShopSort)
      : EMPTY_SHOP_FILTERS.sort,
    page: Number.isFinite(page) && page > 1 ? page : 1,
  };
}

/**
 * Lo que vale lo de siempre no se escribe. Con `seccion`, la base es la página
 * de esa categoría: todo lo que arma direcciones del catálogo pasa por acá.
 */
export function shopUrl(filters: Partial<ShopFilters>): string {
  const f = { ...EMPTY_SHOP_FILTERS, ...filters };
  const base = shopPath(f.section);
  const params = new URLSearchParams();

  if (f.q) params.set("q", f.q);
  for (const slug of f.category) params.append("categoria", slug);
  for (const slug of f.brand) params.append("marca", slug);
  for (const slug of f.color) params.append("color", slug);
  if (f.minPrice !== null) params.set("precioMin", String(f.minPrice));
  if (f.maxPrice !== null) params.set("precioMax", String(f.maxPrice));
  if (f.onSale) params.set("oferta", "1");
  if (f.sort !== "relevancia") params.set("orden", f.sort);
  if (f.page > 1) params.set("pagina", String(f.page));

  const query = params.toString();
  return query ? `${base}?${query}` : base;
}

export function categoryUrl(slug: string): string {
  return `/categorias/${slug}`;
}

export function shopPath(section: string | null): string {
  return section ? categoryUrl(section) : "/productos";
}

/** Vuelve a la página 1: en la 3, un filtro nuevo daría un falso «sin resultados». */
export function urlWithChange(
  filters: ShopFilters,
  change: Partial<ShopFilters>,
): string {
  return shopUrl({ ...filters, ...change, page: 1 });
}

/**
 * La categoría de la página pasa a ser un filtro de `/productos`: elegir otra
 * en el drawer la suma. En `/productos` devuelve lo mismo.
 */
export function asCategoryFilter(f: ShopFilters): ShopFilters {
  if (!f.section) return f;
  return { ...f, section: null, category: [f.section, ...f.category] };
}

export function pageUrl(filters: ShopFilters, page: number): string {
  return shopUrl({ ...filters, page });
}

/** Respeta `MAX_PER_FILTER` también acá, no solo al leer la URL. */
export function toggle(slugList: readonly string[], id: string): string[] {
  if (slugList.includes(id)) return slugList.filter((x) => x !== id);
  if (slugList.length >= MAX_PER_FILTER) return [...slugList];
  return [...slugList, id];
}

/** Búsqueda o filtros; el orden y la página no cuentan. */
export function hasShopFilters(f: ShopFilters): boolean {
  return countShopFilters(f) > 0 || f.q !== "";
}

/**
 * Cuenta valores, no grupos, como los chips. La búsqueda no cuenta y el precio
 * cuenta una vez.
 */
export function countShopFilters(f: ShopFilters): number {
  return (
    f.category.length +
    f.brand.length +
    f.color.length +
    (f.onSale ? 1 : 0) +
    (f.minPrice !== null || f.maxPrice !== null ? 1 : 0)
  );
}

/** Conserva el orden y la categoría de la página. */
export function withoutShopFilters(f: ShopFilters): ShopFilters {
  return { ...EMPTY_SHOP_FILTERS, sort: f.sort, section: f.section };
}

export function urlWithoutFilters(f: ShopFilters): string {
  return shopUrl(withoutShopFilters(f));
}

/**
 * Solo el catálogo sin filtros ni otro orden, en cualquier página y también
 * en la página de una categoría. Lo demás sale `noindex, follow`, no `Disallow`.
 */
export function isCatalogIndexable(f: ShopFilters): boolean {
  return !hasShopFilters(f) && f.sort === EMPTY_SHOP_FILTERS.sort;
}
