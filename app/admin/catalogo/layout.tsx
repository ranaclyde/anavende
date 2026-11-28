import type { Metadata } from "next";

import { AdminHeader } from "@/components/admin/header";
import { CatalogTabs } from "@/components/admin/catalog/tabs";

export const metadata: Metadata = { title: "Catálogo" };

/** Marcas, categorías y colores comparten encabezado y solapas (RF-18). */
export default function CatalogoLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4">
      <AdminHeader
        title="Catálogo"
        subtitle="Marcas, categorías, colores y medios de pago."
      />

      <CatalogTabs />

      {children}
    </div>
  );
}
