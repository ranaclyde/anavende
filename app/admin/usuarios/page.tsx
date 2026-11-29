import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AdminHeader } from "@/components/admin/header";
import { AdminPagination } from "@/components/admin/pagination";
import { FilterBar } from "@/components/admin/users/filters";
import { UserList } from "@/components/admin/users/list";
import { AccountStatusTabs } from "@/components/admin/users/tabs";
import { Button } from "@/components/ui/button";
import {
  PAGE_SIZE,
  readFilters,
  filtersUrl,
  type SearchParamsRecord,
} from "@/modules/users/admin/filters";
import { countByStatus, listUsers } from "@/modules/users/admin/queries";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Usuarios" };

/**
 * Compradores y administradoras en la misma lista (RF-26). No hay «eliminar»:
 * un comprador con órdenes no se borra (§5.6).
 */
export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  await requireAdmin();

  const filters = readFilters(await searchParams);
  const [{ users, total }, count] = await Promise.all([
    listUsers(filters),
    countByStatus(),
  ]);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (filters.page > pageCount) {
    redirect(filtersUrl({ ...filters, page: pageCount }));
  }

  return (
    <div className="flex flex-col gap-4">
      <AdminHeader
        title="Usuarios"
        subtitle="Quién compra, quién entra al panel, y en qué estado está cada cuenta."
        actions={
          <Button asChild variant="brand" size="sm">
            <Link href="/admin/usuarios/nuevo">
              <Plus aria-hidden />
              Nueva cuenta
            </Link>
          </Button>
        }
      />

      <AccountStatusTabs filters={filters} count={count} />
      <FilterBar filters={filters} total={total} perPage={PAGE_SIZE} />
      <UserList users={users} filters={filters} />
      <AdminPagination
        page={filters.page}
        pageCount={pageCount}
        href={(n) => filtersUrl({ ...filters, page: n })}
      />
    </div>
  );
}
