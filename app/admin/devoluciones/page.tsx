import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AdminHeader } from "@/components/admin/header";
import { FilterBar } from "@/components/admin/returns/filters";
import { ReturnList, NoReturns } from "@/components/admin/returns/list";
import { AdminPagination } from "@/components/admin/pagination";
import { AdminTabs } from "@/components/admin/tabs";
import { GuidedHints, type HintStep } from "@/components/ui/guided-hints";
import {
  STATUSES,
  PAGE_SIZE,
  readFilters,
  filtersUrl,
  type SearchParamsRecord,
} from "@/modules/returns/filters";
import { countReturnsByStatus, listReturns } from "@/modules/returns/queries";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Devoluciones" };

/** «Anular» es opcional: puede no haber ninguna vigente en la página. */
const RETURNS_STEPS: HintStep[] = [
  {
    element: "orden-de-la-devolucion",
    title: "Cada una con su orden",
    text: "Se cargan desde la orden finalizada, con «Registrar devolución». Tocá el número para ir a ella.",
  },
  {
    element: "stock-de-la-devolucion",
    title: "¿Volvió o no?",
    text: "Las dos se descuentan de las ventas en Reportes. La diferencia es solo el stock.",
  },
  {
    element: "anular-devolucion",
    title: "¿Te equivocaste?",
    text: "Una devolución no se edita: anulala y cargala de nuevo desde la orden.",
    optional: true,
  },
];

/**
 * Solo consulta (RF-25): una devolución se registra desde el detalle de su
 * orden.
 */
export default async function AdminReturnsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  await requireAdmin();

  const filters = readFilters(await searchParams);

  const [{ returns, total }, count] = await Promise.all([
    listReturns(filters),
    countReturnsByStatus(),
  ]);
  const hasAny = count.recorded + count.voided > 0;
  const countFor = {
    todas: count.recorded + count.voided,
    registradas: count.recorded,
    anuladas: count.voided,
  };

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  // Una página que ya no existe lleva a la última que sí.
  if (filters.page > pageCount) {
    redirect(filtersUrl({ ...filters, page: pageCount }));
  }

  return (
    <div className="flex flex-col gap-4">
      <AdminHeader
        title="Devoluciones"
        subtitle="Las devoluciones de productos por órdenes."
        actions={
          hasAny ? (
            <GuidedHints
              id="panel-devoluciones"
              hintSteps={RETURNS_STEPS}
              size="sm"
            />
          ) : null
        }
      />

      {/* Sin ninguna, no se muestran los filtros (§8). */}
      {!hasAny ? (
        <NoReturns />
      ) : (
        <>
          {/* «Todas» es la de fábrica (`filters.ts`). */}
          <AdminTabs
            label="Filtrar por estado"
            variant="segmentado"
            countLabel={(n) => (n === 1 ? "1 devolución" : `${n} devoluciones`)}
            tabs={STATUSES.map(({ value, label }) => ({
              href: filtersUrl({ ...filters, status: value, page: 1 }),
              label,
              isActive: filters.status === value,
              count: countFor[value],
            }))}
          />
          <FilterBar filters={filters} total={total} perPage={PAGE_SIZE} />
          <ReturnList returns={returns} />
          <AdminPagination
            page={filters.page}
            pageCount={pageCount}
            href={(n) => filtersUrl({ ...filters, page: n })}
          />
        </>
      )}
    </div>
  );
}
