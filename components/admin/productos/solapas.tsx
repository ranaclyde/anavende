import { SolapasDelPanel } from "@/components/admin/solapas";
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
    <SolapasDelPanel
      etiqueta="Filtrar por estado del producto"
      variante="segmentado"
      nombraElConteo={(n) => (n === 1 ? "1 producto" : `${n} productos`)}
      solapas={STATUSES.map(({ value, label }) => ({
        href: filtersUrl({ ...filtros, status: value, page: 1 }),
        etiqueta: label,
        activa: filtros.status === value,
        cuantos: conteo[value],
      }))}
    />
  );
}
