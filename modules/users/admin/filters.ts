// No es `server-only`: la consulta lee estos valores y la barra los escribe.

import {
  pageParam as readPage,
  paramText,
  oneOf,
  type SearchParamsRecord,
} from "@/lib/url-filters";

export type { SearchParamsRecord };

export const ROLES = [
  { value: "todos", label: "Todos los roles" },
  { value: "admin", label: "Administradoras" },
  { value: "customer", label: "Compradores" },
] as const;

export type RoleFilter = (typeof ROLES)[number]["value"];

/**
 * «Baja pedida» no es un estado de la cuenta (sigue activa, en solo lectura)
 * sino trabajo por hacer: es a donde lleva el aviso de pendientes del panel.
 */
export const STATUSES = [
  { value: "todos", label: "Todas" },
  { value: "activos", label: "Activas" },
  { value: "bloqueados", label: "Bloqueadas" },
  { value: "baja-pedida", label: "Baja pedida" },
  { value: "dados-de-baja", label: "Dadas de baja" },
] as const;

export type StatusFilter = (typeof STATUSES)[number]["value"];

export type UserFilters = {
  q: string;
  role: RoleFilter;
  status: StatusFilter;
  page: number;
};

export const EMPTY_FILTERS: UserFilters = {
  q: "",
  role: "todos",
  status: "todos",
  page: 1,
};

export const PAGE_SIZE = 40;

export function readFilters(params: SearchParamsRecord): UserFilters {
  return {
    q: paramText(params.q),
    role: oneOf(params.rol, ROLES, EMPTY_FILTERS.role),
    status: oneOf(params.estado, STATUSES, EMPTY_FILTERS.status),
    page: readPage(params.pagina),
  };
}

export function filtersUrl(
  filters: UserFilters,
  base = "/admin/usuarios",
): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.role !== "todos") params.set("rol", filters.role);
  if (filters.status !== "todos") params.set("estado", filters.status);
  if (filters.page > 1) params.set("pagina", String(filters.page));

  const query = params.toString();
  return query ? `${base}?${query}` : base;
}

/** El estado no cuenta: es una solapa, y «Limpiar todo» no cambia de solapa. */
export function hasFilters(filters: UserFilters): boolean {
  return filters.q !== "" || filters.role !== "todos";
}

export function withoutFilters(filters: UserFilters): UserFilters {
  return { ...EMPTY_FILTERS, status: filters.status };
}
