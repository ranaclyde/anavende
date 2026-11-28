import { SolapasDelPanel } from "@/components/admin/solapas";
import {
  STATUSES,
  filtersUrl,
  type StatusFilter,
  type UserFilters,
} from "@/modules/users/admin/filters";

/**
 * Las solapas por estado de las cuentas — RF-26, RF-34, DR §6.9. El conteo
 * es del total y no del filtro puesto. Cambiar de solapa conserva la búsqueda
 * y el rol, y vuelve a la página 1.
 */
export function SolapasDeEstadoDeCuenta({
  filtros,
  conteo,
}: {
  filtros: UserFilters;
  conteo: Record<StatusFilter, number>;
}) {
  return (
    <SolapasDelPanel
      etiqueta="Filtrar por estado de la cuenta"
      variante="segmentado"
      nombraElConteo={(n) => (n === 1 ? "1 cuenta" : `${n} cuentas`)}
      solapas={STATUSES.map(({ value, label }) => ({
        href: filtersUrl({ ...filtros, status: value, page: 1 }),
        etiqueta: label,
        activa: filtros.status === value,
        cuantos: conteo[value],
      }))}
    />
  );
}
