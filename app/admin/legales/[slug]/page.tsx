import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { LegalTextForm } from "@/components/admin/legal/form";
import { dateWithTime } from "@/lib/dates";
import { readLegalText } from "@/modules/content/legal-text";
import { legalPage } from "@/modules/content/legal-pages";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Legales" };

type Props = { params: Promise<{ slug: string }> };

/** Los textos legales, editables sin deploy (RF-29). */
export default async function EditLegalTextPage({ params }: Props) {
  await requireAdmin();

  const { slug } = await params;
  const page = legalPage(slug);
  if (!page) notFound();

  const text = await readLegalText(page.slug);

  return (
    <LegalTextForm
      slug={page.slug}
      title={page.title}
      content={text?.content ?? ""}
      updatedAt={text ? dateWithTime(text.updatedAt.toISOString()) : "nunca"}
    />
  );
}
