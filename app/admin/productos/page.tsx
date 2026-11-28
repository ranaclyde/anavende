import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";

import { AdminHeader } from "@/components/admin/header";
import { AdminPagination } from "@/components/admin/pagination";
import { FilterBar } from "@/components/admin/products/filters";
import { ProductList, NoProducts } from "@/components/admin/products/list";
import { ProductStatusTabs } from "@/components/admin/products/tabs";
import { Button } from "@/components/ui/button";
import {
  readFilters,
  PAGE_SIZE,
  filtersUrl,
  type SearchParamsRecord,
} from "@/modules/catalog/products/filters";
import {
  countByStatus,
  listProducts,
  productOptions,
} from "@/modules/catalog/products/queries";
import { readLowStockThreshold } from "@/modules/settings/queries";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Productos" };

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  await requireAdmin();

  const filters = readFilters(await searchParams);

  // Antes que el listado: «para reponer» se filtra en la base con el umbral.
  const threshold = await readLowStockThreshold();

  // `matches` pasa solapa y filtros (decide las páginas); `count` es
  // por solapa sin filtros (separa «no cargaste ninguno» de «ninguno
  // coincide»).
  const [{ products, total: matches }, count, { brands, categories }] =
    await Promise.all([
      listProducts(filters, threshold),
      countByStatus(),
      productOptions(),
    ]);

  // Una página que ya no existe lleva a la última que sí.
  const pageCount = Math.max(1, Math.ceil(matches / PAGE_SIZE));
  if (filters.page > pageCount) {
    redirect(filtersUrl({ ...filters, page: pageCount }));
  }

  return (
    <div className="flex flex-col gap-4">
      <AdminHeader
        title="Productos"
        subtitle="Lo que se ve en la tienda: nombre, precio, stock y estado."
        actions={
          /* Con el catálogo vacío lo ofrece el estado vacío: un solo botón de
             marca por pantalla (§6.3). */
          count.todos === 0 ? null : (
            <Button asChild variant="brand" size="sm">
              <Link href="/admin/productos/nuevo">
                <Plus aria-hidden />
                Nuevo producto
              </Link>
            </Button>
          )
        }
      />

      {/* Sin productos, no se muestran solapas ni filtros (§8). */}
      {count.todos === 0 ? (
        <NoProducts />
      ) : (
        <>
          <ProductStatusTabs filters={filters} count={count} />

          <FilterBar
            filters={filters}
            brands={brands}
            categories={categories}
            shown={matches}
            // El total es el de la solapa, no el del catálogo entero.
            total={count[filters.status]}
            perPage={PAGE_SIZE}
          />

          <ProductList
            items={products}
            filters={filters}
            threshold={threshold}
          />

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
