import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { EncabezadoDePanel } from "@/components/admin/encabezado";
import { FormularioDeTextoLegal } from "@/components/admin/legales/formulario";
import { SolapasDeLegales } from "@/components/admin/legales/solapas";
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
      <EncabezadoDePanel
        titulo="Legales"
        bajada="Páginas legales de la tienda."
      />

      <SolapasDeLegales />

      <FormularioDeTextoLegal
        slug={pagina.slug}
        titulo={pagina.title}
        contenido={texto?.content ?? ""}
        actualizada={
          texto ? dateWithTime(texto.updatedAt.toISOString()) : "nunca"
        }
      />
    </div>
  );
}
