import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AdminHeader } from "@/components/admin/header";
import { LegalTextForm } from "@/components/admin/legal/form";
import { SellerForm } from "@/components/admin/legal/seller-form";
import { LegalTabs } from "@/components/admin/legal/tabs";
import { dateWithTime } from "@/lib/dates";
import { readLegalText } from "@/modules/content/legal-text";
import { legalPage } from "@/modules/content/legal-pages";
import { readSellerDetails } from "@/modules/settings/queries";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Legales" };

type Props = { params: Promise<{ slug: string }> };

/** Los textos legales, editables sin deploy (RF-29). */
export default async function EditLegalTextPage({ params }: Props) {
  await requireAdmin();

  const { slug } = await params;
  const page = legalPage(slug);
  if (!page) notFound();

  const [text, seller] = await Promise.all([
    readLegalText(page.slug),
    readSellerDetails(),
  ]);

  return (
    <div className="flex w-full max-w-admin-form flex-col gap-4 xl:max-w-none">
      <AdminHeader title="Legales" subtitle="Páginas legales de la tienda." />

      <LegalTabs />

      {/* En la computadora ancha, quién vende al costado del texto; antes, en su solapa. */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
        <LegalTextForm
          slug={page.slug}
          title={page.title}
          content={text?.content ?? ""}
          updatedAt={
            text ? dateWithTime(text.updatedAt.toISOString()) : "nunca"
          }
        />
        <div className="max-xl:hidden">
          <SellerForm {...seller} />
        </div>
      </div>
    </div>
  );
}
