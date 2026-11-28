// Paginación de marcas, categorías, colores y medios de pago. No es
// `server-only`: la consulta lee la página y la pantalla escribe los enlaces.

import {
  pageParam as readPage,
  type SearchParamsRecord,
} from "@/lib/url-filters";

export type { SearchParamsRecord };

export const PAGE_SIZE = 40;

export function readCatalogPage(params: SearchParamsRecord): number {
  return readPage(params.pagina);
}

/** La primera página no se escribe en la URL. */
export function pageUrl(base: string, page: number): string {
  return page > 1 ? `${base}?pagina=${page}` : base;
}

/** Nunca menos de una. */
export function pageCountFor(total: number): number {
  return Math.max(1, Math.ceil(total / PAGE_SIZE));
}
