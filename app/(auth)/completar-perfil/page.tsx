import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { CompleteProfileForm } from "@/components/shop/complete-profile-form";
import { getIdentity, getSession } from "@/lib/session";
import { googleName } from "@/modules/users/google-profile";

export const metadata: Metadata = { title: "Completá tu perfil" };

/** Ningún proveedor social entrega el teléfono (§13.4). */
export default async function CompletarPerfil({
  searchParams,
}: {
  searchParams: Promise<{ volver?: string }>;
}) {
  const identidad = await getIdentity();
  if (!identidad) redirect("/ingresar");

  if (await getSession()) redirect("/mi-cuenta");

  const [{ volver }, deGoogle] = await Promise.all([
    searchParams,
    googleName(identidad.userId),
  ]);
  return (
    <CompleteProfileForm
      email={identidad.email}
      suggestedName={identidad.suggestedName}
      nameParts={deGoogle}
      returnTo={volver}
    />
  );
}
