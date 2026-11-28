// No es `server-only`: la consulta lee estos valores y la barra los escribe.

import {
  dateParam,
  pageParam as readPage,
  oneOf,
  type SearchParamsRecord,
} from "@/lib/url-filters";

export type { SearchParamsRecord };

/**
 * «Todas» por omisión: una anulada no se borra, y quien la registró por error
 * tiene que poder encontrarla.
 */
export const STATUSES = [
  { value: "todas", label: "Todas" },
  { value: "registradas", label: "Registradas" },
  { value: "anuladas", label: "Anuladas" },
] as const;

export type StatusFilter = (typeof STATUSES)[number]["value"];

/** «Con reposición» es la que repone algo, aunque no sea todo. */
export const RESTOCK_OPTIONS = [
  { value: "todas", label: "Repongan o no" },
  { value: "con", label: "Con reposición" },
  { value: "sin", label: "Sin reposición" },
] as const;

export type RestockFilter = (typeof RESTOCK_OPTIONS)[number]["value"];

export type ReturnFilters = {
  status: StatusFilter;
  restock: RestockFilter;
  /** `AAAA-MM-DD` o `""`. Es lo que escribe y lee un `<input type="date">`. */
  from: string;
  to: string;
  page: number;
};

export const EMPTY_FILTERS: ReturnFilters = {
  status: "todas",
  restock: "todas",
  from: "",
  to: "",
  page: 1,
};

export const PAGE_SIZE = 40;

/** Las fechas dadas vuelta se enderezan en vez de devolver cero resultados. */
export function readFilters(params: SearchParamsRecord): ReturnFilters {
  const from = dateParam(params.desde);
  const to = dateParam(params.hasta);
  const reversed = from && to && from > to;

  return {
    status: oneOf(params.estado, STATUSES, EMPTY_FILTERS.status),
    restock: oneOf(params.reposicion, RESTOCK_OPTIONS, EMPTY_FILTERS.restock),
    from: reversed ? to : from,
    to: reversed ? from : to,
    page: readPage(params.pagina),
  };
}

/** Lo que coincide con el valor por omisión no se escribe en la URL. */
export function filtersUrl(
  filters: ReturnFilters,
  base = "/admin/devoluciones",
): string {
  const params = new URLSearchParams();
  if (filters.status !== "todas") params.set("estado", filters.status);
  if (filters.restock !== "todas") {
    params.set("reposicion", filters.restock);
  }
  if (filters.from) params.set("desde", filters.from);
  if (filters.to) params.set("hasta", filters.to);
  if (filters.page > 1) params.set("pagina", String(filters.page));

  const query = params.toString();
  return query ? `${base}?${query}` : base;
}

export function hasFilters(filters: ReturnFilters): boolean {
  return (
    filters.status !== "todas" ||
    filters.restock !== "todas" ||
    filters.from !== "" ||
    filters.to !== ""
  );
}
