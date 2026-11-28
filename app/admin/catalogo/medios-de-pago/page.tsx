import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PaymentMethodList } from "@/components/admin/payments/list";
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

export default async function CatalogPaymentMethodsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  await requireAdmin();

  const page = readCatalogPage(await searchParams);
  const { items, total } = await listPaymentMethods(page);

  // Una página que ya no existe lleva a la última que sí.
  const pageCount = pageCountFor(total);
  if (page > pageCount) redirect(pageUrl(BASE, pageCount));

  return (
    <PaymentMethodList
      items={items}
      total={total}
      page={page}
      pageCount={pageCount}
      base={BASE}
    />
  );
}
