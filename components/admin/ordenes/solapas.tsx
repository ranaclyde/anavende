import { SolapasDelPanel } from "@/components/admin/solapas";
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
    <SolapasDelPanel
      etiqueta="Filtrar por estado"
      variante="segmentado"
      nombraElConteo={(n) => (n === 1 ? "1 orden" : `${n} órdenes`)}
      solapas={TABS.map(({ value, label, status }) => ({
        href: filtersUrl({ ...filtros, tab: value, page: 1 }),
        etiqueta: label,
        activa: filtros.tab === value,
        cuantos: status === null ? total : conteo[status],
      }))}
    />
  );
}
