import type { Metadata } from "next";

import { VerificationNotice } from "@/components/shop/verification-notice";

export const metadata: Metadata = { title: "Revisá tu email" };

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; volver?: string }>;
}) {
  const { email, volver: returnTo } = await searchParams;
  return <VerificationNotice email={email} returnTo={returnTo} />;
}
