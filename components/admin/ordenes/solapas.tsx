import { AdminTabs } from "@/components/admin/tabs";
import type { OrderStatus } from "@/modules/orders/statuses";
import {
  TABS,
  filtersUrl,
  type OrderFilters,
} from "@/modules/orders/filters-admin";

/** El conteo es del total, no del filtro puesto (DR §6.9). */
export function SolapasDeEstado({
  filtros,
  conteo,
}: {
  filtros: OrderFilters;
  conteo: Record<OrderStatus, number>;
}) {
  const total = conteo.activa + conteo.finalizada + conteo.cancelada;

  return (
    <AdminTabs
      label="Filtrar por estado"
      variant="segmentado"
      countLabel={(n) => (n === 1 ? "1 orden" : `${n} órdenes`)}
      tabs={TABS.map(({ value, label, status }) => ({
        href: filtersUrl({ ...filtros, tab: value, page: 1 }),
        label: label,
        isActive: filtros.tab === value,
        count: status === null ? total : conteo[status],
      }))}
    />
  );
}
