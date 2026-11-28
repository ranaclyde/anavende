import type { Metadata } from "next";

import { VerificationNotice } from "@/components/shop/verification-notice";

export const metadata: Metadata = { title: "Revisá tu email" };

export default async function Verificar({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; volver?: string }>;
}) {
  const { email, volver } = await searchParams;
  return <VerificationNotice email={email} returnTo={volver} />;
}
