import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { CompleteProfileForm } from "@/components/shop/complete-profile-form";
import { getIdentity, getSession } from "@/lib/session";
import { googleName } from "@/modules/users/google-profile";

export const metadata: Metadata = { title: "Completá tu perfil" };

/** Ningún proveedor social entrega el teléfono (§13.4). */
export default async function CompleteProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ volver?: string }>;
}) {
  const identity = await getIdentity();
  if (!identity) redirect("/ingresar");

  if (await getSession()) redirect("/mi-cuenta");

  const [{ volver: returnTo }, googleNameParts] = await Promise.all([
    searchParams,
    googleName(identity.userId),
  ]);
  return (
    <CompleteProfileForm
      email={identity.email}
      suggestedName={identity.suggestedName}
      nameParts={googleNameParts}
      returnTo={returnTo}
    />
  );
}
