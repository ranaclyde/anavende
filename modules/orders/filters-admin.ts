// Sin `server-only`: la consulta lee los filtros de la URL y la barra los escribe.

import {
  dateParam,
  pageParam as readPage,
  paramText,
  oneOf,
  type SearchParamsRecord,
} from "@/lib/url-filters";
import type { OrderStatus } from "@/modules/orders/statuses";

export type { SearchParamsRecord };

export const TABS = [
  { value: "activas", label: "Activas", status: "activa" },
  { value: "finalizadas", label: "Finalizadas", status: "finalizada" },
  { value: "canceladas", label: "Canceladas", status: "cancelada" },
  { value: "todas", label: "Todas", status: null },
] as const satisfies readonly {
  value: string;
  label: string;
  status: OrderStatus | null;
}[];

export type Tab = (typeof TABS)[number]["value"];

export function tabStatus(tab: Tab): OrderStatus | null {
  return TABS.find((s) => s.value === tab)!.status;
}

export const ORIGINS = [
  { value: "todos", label: "Web y manuales" },
  { value: "web", label: "Solo web" },
  { value: "manual", label: "Solo manuales" },
] as const;

export type OriginFilter = (typeof ORIGINS)[number]["value"];

export type OrderFilters = {
  tab: Tab;
  /** Número de orden, nombre o email del comprador. */
  q: string;
  origin: OriginFilter;
  /** `AAAA-MM-DD` o `""`, como un `<input type="date">`. */
  from: string;
  to: string;
  page: number;
};

export const EMPTY_FILTERS: OrderFilters = {
  tab: "activas",
  q: "",
  origin: "todos",
  from: "",
  to: "",
  page: 1,
};

/** Distinto de los 24 de la tienda a propósito: acá son filas de tabla, no tarjetas. */
export const PAGE_SIZE = 40;

/**
 * Lee los filtros de la URL sin fallar nunca: lo que no se reconoce queda en
 * el valor de siempre, y un rango de fechas dado vuelta se endereza.
 */
export function readFilters(params: SearchParamsRecord): OrderFilters {
  const from = dateParam(params.desde);
  const to = dateParam(params.hasta);
  const reversed = from && to && from > to;
  const page = readPage(params.pagina);

  return {
    tab: oneOf(params.estado, TABS, EMPTY_FILTERS.tab),
    q: paramText(params.q),
    origin: oneOf(params.origen, ORIGINS, EMPTY_FILTERS.origin),
    from: reversed ? to : from,
    to: reversed ? from : to,
    page,
  };
}

/** Lo que coincide con el valor de siempre no se escribe en la URL. */
export function filtersUrl(
  filters: OrderFilters,
  base = "/admin/ordenes",
): string {
  const params = new URLSearchParams();
  if (filters.tab !== "activas") params.set("estado", filters.tab);
  if (filters.q) params.set("q", filters.q);
  if (filters.origin !== "todos") params.set("origen", filters.origin);
  if (filters.from) params.set("desde", filters.from);
  if (filters.to) params.set("hasta", filters.to);
  if (filters.page > 1) params.set("pagina", String(filters.page));

  const query = params.toString();
  return query ? `${base}?${query}` : base;
}

/** La solapa no cuenta como filtro. */
export function hasFilters(filters: OrderFilters): boolean {
  return (
    filters.q !== "" ||
    filters.origin !== "todos" ||
    filters.from !== "" ||
    filters.to !== ""
  );
}

/** Conserva la solapa. */
export function withoutFilters(filters: OrderFilters): OrderFilters {
  return { ...EMPTY_FILTERS, tab: filters.tab };
}
