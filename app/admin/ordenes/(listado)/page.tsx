import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AdminHeader } from "@/components/admin/header";
import { FilterBar } from "@/components/admin/orders/filters";
import { OrderList, NoOrders } from "@/components/admin/orders/list";
import { StatusTabs } from "@/components/admin/orders/tabs";
import { AdminPagination } from "@/components/admin/pagination";
import { Button } from "@/components/ui/button";
import {
  PAGE_SIZE,
  readFilters,
  filtersUrl,
  type SearchParamsRecord,
} from "@/modules/orders/filters-admin";
import { countByStatus, listAdminOrders } from "@/modules/orders/queries-admin";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Órdenes" };

/**
 * Abre en «Activas», lo que hay que preparar. El estado vive en la URL
 * (§10.2): el inicio del panel y los emails enlazan a vistas concretas.
 */
export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  await requireAdmin();

  const filters = readFilters(await searchParams);

  const [{ orders, total }, count] = await Promise.all([
    listAdminOrders(filters),
    countByStatus(),
  ]);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  // Una página que ya no existe lleva a la última que sí.
  if (filters.page > pageCount) {
    redirect(filtersUrl({ ...filters, page: pageCount }));
  }

  const hasOrders = count.activa + count.finalizada + count.cancelada > 0;

  return (
    <div className="flex flex-col gap-4">
      <AdminHeader
        title="Órdenes"
        subtitle="Los pedidos de la tienda y los que cargues a mano, con su estado."
        actions={
          /* RF-24: arriba, porque no actúa sobre lo que se está mirando. */
          <Button asChild variant="brand" size="sm">
            <Link href="/admin/ordenes/nueva">
              <Plus aria-hidden />
              Nueva orden
            </Link>
          </Button>
        }
      />

      {/* Sin órdenes, no se muestran solapas ni filtros (§8). */}
      {!hasOrders ? (
        <NoOrders />
      ) : (
        <>
          <StatusTabs filters={filters} count={count} />
          <FilterBar filters={filters} total={total} perPage={PAGE_SIZE} />
          <OrderList orders={orders} filters={filters} />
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
