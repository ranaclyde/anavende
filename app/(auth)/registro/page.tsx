import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { SignUpForm } from "@/components/shop/sign-up-form";
import { getIdentity } from "@/lib/session";
import { availableProviders } from "@/modules/users/providers";

export const metadata: Metadata = { title: "Crear cuenta" };

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ volver?: string }>;
}) {
  if (await getIdentity()) redirect("/mi-cuenta");

  const [{ volver: returnTo }, providers] = await Promise.all([
    searchParams,
    availableProviders(),
  ]);
  return <SignUpForm returnTo={returnTo} providers={providers} />;
}
