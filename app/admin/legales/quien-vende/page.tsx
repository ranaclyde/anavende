import type { Metadata } from "next";

import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Quién vende · Legales" };

/** El formulario lo dibuja el layout (`LegalFrame`), que ya tiene los datos. */
export default async function SellerDetailsPage() {
  await requireAdmin();

  return null;
}
