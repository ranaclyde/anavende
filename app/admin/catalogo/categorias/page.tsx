import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { CatalogPanel } from "@/components/admin/catalog/panel";
import {
  pageCountFor,
  readCatalogPage,
  pageUrl,
  type SearchParamsRecord,
} from "@/modules/catalog/pagination";
import { listCategories, listRelatable } from "@/modules/catalog/queries";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Categorías" };

const BASE = "/admin/catalogo/categorias";

export default async function CatalogCategoriesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  await requireAdmin();

  const page = readCatalogPage(await searchParams);
  const [{ items, total }, relatable] = await Promise.all([
    listCategories(page),
    listRelatable(),
  ]);

  // Una página que ya no existe lleva a la última que sí.
  const pageCount = pageCountFor(total);
  if (page > pageCount) redirect(pageUrl(BASE, pageCount));

  return (
    <CatalogPanel
      kind="categoria"
      items={items}
      total={total}
      page={page}
      pageCount={pageCount}
      base={BASE}
      relatable={relatable}
    />
  );
}
