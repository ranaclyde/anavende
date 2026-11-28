import { redirect } from "next/navigation";

import { LEGAL_PAGES } from "@/modules/content/legal-pages";
import { requireAdmin } from "@/lib/session";

/** El menú lleva acá; la sección empieza en la primera página. */
export default async function LegalIndexPage() {
  await requireAdmin();

  redirect(`/admin/legales/${LEGAL_PAGES[0].slug}`);
}
