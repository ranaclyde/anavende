import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PanelDeCatalogo } from "@/components/admin/catalogo/panel";
import {
  pageCountFor,
  readCatalogPage,
  pageUrl,
  type SearchParamsRecord,
} from "@/modules/catalog/pagination";
import { listColors } from "@/modules/catalog/queries";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Colores" };

const BASE = "/admin/catalogo/colores";

export default async function ColoresDelCatalogo({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  await requireAdmin();

  const pagina = readCatalogPage(await searchParams);
  const { items, total } = await listColors(pagina);

  // Una página que ya no existe lleva a la última que sí.
  const paginas = pageCountFor(total);
  if (pagina > paginas) redirect(pageUrl(BASE, paginas));

  return (
    <PanelDeCatalogo
      tipo="color"
      items={items}
      total={total}
      pagina={pagina}
      paginas={paginas}
      base={BASE}
    />
  );
}
