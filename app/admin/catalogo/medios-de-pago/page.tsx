import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ListadoDeMediosDePago } from "@/components/admin/pagos/listado";
import {
  pageCountFor,
  readCatalogPage,
  pageUrl,
  type SearchParamsRecord,
} from "@/modules/catalog/pagination";
import { listPaymentMethods } from "@/modules/settings/queries";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Medios de pago" };

const BASE = "/admin/catalogo/medios-de-pago";

export default async function MediosDePagoDelCatalogo({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  await requireAdmin();

  const pagina = readCatalogPage(await searchParams);
  const { items, total } = await listPaymentMethods(pagina);

  // Una página que ya no existe lleva a la última que sí.
  const paginas = pageCountFor(total);
  if (pagina > paginas) redirect(pageUrl(BASE, paginas));

  return (
    <ListadoDeMediosDePago
      items={items}
      total={total}
      pagina={pagina}
      paginas={paginas}
      base={BASE}
    />
  );
}
