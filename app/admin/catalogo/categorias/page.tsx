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

export default async function CategoriasDelCatalogo({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  await requireAdmin();

  const pagina = readCatalogPage(await searchParams);
  const [{ items, total }, relacionables] = await Promise.all([
    listCategories(pagina),
    listRelatable(),
  ]);

  // Una página que ya no existe lleva a la última que sí.
  const paginas = pageCountFor(total);
  if (pagina > paginas) redirect(pageUrl(BASE, paginas));

  return (
    <CatalogPanel
      kind="categoria"
      items={items}
      total={total}
      page={pagina}
      pageCount={paginas}
      base={BASE}
      relatable={relacionables}
    />
  );
}
