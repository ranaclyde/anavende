import { AdminTabs } from "@/components/admin/tabs";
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
export function AccountStatusTabs({
  filters,
  count,
}: {
  filters: UserFilters;
  count: Record<StatusFilter, number>;
}) {
  return (
    <AdminTabs
      label="Filtrar por estado de la cuenta"
      variant="segmentado"
      countLabel={(n) => (n === 1 ? "1 cuenta" : `${n} cuentas`)}
      tabs={STATUSES.map(({ value, label }) => ({
        href: filtersUrl({ ...filters, status: value, page: 1 }),
        label,
        isActive: filters.status === value,
        count: count[value],
      }))}
    />
  );
}
