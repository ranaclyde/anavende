import { AdminTabs } from "@/components/admin/tabs";
import {
  STATUSES,
  filtersUrl,
  type ProductStatusFilter,
  type ProductFilters,
} from "@/modules/catalog/products/filters";

/**
 * El conteo es del total, no del filtro puesto. Cambiar de solapa conserva
 * búsqueda, filtros y orden, y vuelve a la página 1: la 3 de los activos puede
 * no existir entre los inactivos.
 */
export function SolapasDeEstadoDeProducto({
  filtros,
  conteo,
}: {
  filtros: ProductFilters;
  conteo: Record<ProductStatusFilter, number>;
}) {
  return (
    <AdminTabs
      label="Filtrar por estado del producto"
      variant="segmentado"
      countLabel={(n) => (n === 1 ? "1 producto" : `${n} productos`)}
      tabs={STATUSES.map(({ value, label }) => ({
        href: filtersUrl({ ...filtros, status: value, page: 1 }),
        label: label,
        isActive: filtros.status === value,
        count: conteo[value],
      }))}
    />
  );
}
