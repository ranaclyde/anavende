import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AdminHeader } from "@/components/admin/header";
import { LegalTextForm } from "@/components/admin/legal/form";
import { LegalTabs } from "@/components/admin/legal/tabs";
import { dateWithTime } from "@/lib/dates";
import { readLegalText } from "@/modules/content/legal-text";
import { legalPage } from "@/modules/content/legal-pages";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Legales" };

type Props = { params: Promise<{ slug: string }> };

/** Los textos legales, editables sin deploy (RF-29). */
export default async function EditarTextoLegal({ params }: Props) {
  await requireAdmin();

  const { slug } = await params;
  const pagina = legalPage(slug);
  if (!pagina) notFound();

  const texto = await readLegalText(pagina.slug);

  return (
    <div className="flex w-full max-w-admin-form flex-col gap-4">
      <AdminHeader title="Legales" subtitle="Páginas legales de la tienda." />

      <LegalTabs />

      <LegalTextForm
        slug={pagina.slug}
        title={pagina.title}
        content={texto?.content ?? ""}
        updatedAt={
          texto ? dateWithTime(texto.updatedAt.toISOString()) : "nunca"
        }
      />
    </div>
  );
}
