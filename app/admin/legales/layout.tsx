import { AdminHeader } from "@/components/admin/header";
import { LegalFrame } from "@/components/admin/legal/frame";
import { SellerForm } from "@/components/admin/legal/seller-form";
import { requireAdmin } from "@/lib/session";
import { readSellerDetails } from "@/modules/settings/queries";

/** Las páginas legales y quién vende comparten encabezado y solapas (RF-29). */
export default async function LegalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireAdmin();

  const seller = await readSellerDetails();

  return (
    <LegalFrame
      header={
        <AdminHeader title="Legales" subtitle="Páginas legales de la tienda." />
      }
      seller={<SellerForm {...seller} />}
    >
      {children}
    </LegalFrame>
  );
}
