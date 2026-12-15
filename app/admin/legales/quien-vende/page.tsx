import type { Metadata } from "next";

import { AdminHeader } from "@/components/admin/header";
import { SellerForm } from "@/components/admin/legal/seller-form";
import { LegalTabs } from "@/components/admin/legal/tabs";
import { requireAdmin } from "@/lib/session";
import { readSellerDetails } from "@/modules/settings/queries";

export const metadata: Metadata = { title: "Quién vende · Legales" };

/** La solapa de quién vende (RF-29); en la computadora ancha va al costado del texto. */
export default async function SellerDetailsPage() {
  await requireAdmin();

  const seller = await readSellerDetails();

  return (
    <div className="flex w-full max-w-admin-form flex-col gap-4">
      <AdminHeader title="Legales" subtitle="Páginas legales de la tienda." />

      <LegalTabs />

      <SellerForm {...seller} />
    </div>
  );
}
