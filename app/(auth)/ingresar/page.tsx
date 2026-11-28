import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/shop/login-form";
import { internalRedirectTarget } from "@/lib/redirect-target";
import { getIdentity, getSession } from "@/lib/session";
import { readWhatsappNumber } from "@/modules/settings/queries";
import { availableProviders } from "@/modules/users/providers";

export const metadata: Metadata = { title: "Ingresar" };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ volver?: string }>;
}) {
  const [identity, session, { volver: returnTo }] = await Promise.all([
    getIdentity(),
    getSession(),
    searchParams,
  ]);

  // Sin perfil (entró con Google y no lo completó) va a completarlo y
  // conserva la vuelta, solo si es un destino interno.
  if (identity && !session) {
    const internalTarget = internalRedirectTarget(returnTo);
    redirect(
      internalTarget
        ? `/completar-perfil?volver=${encodeURIComponent(internalTarget)}`
        : "/completar-perfil",
    );
  }
  if (identity) redirect("/mi-cuenta");

  // Para el aviso de cuenta bloqueada (RF-27). Se lee siempre: cuando hace
  // falta ya estamos en el navegador.
  const [whatsapp, providers] = await Promise.all([
    readWhatsappNumber().catch((error: unknown) => {
      console.error("[ingresar] No se pudo leer el número de WhatsApp.", error);
      return null;
    }),
    availableProviders(),
  ]);

  return (
    <LoginForm returnTo={returnTo} whatsapp={whatsapp} providers={providers} />
  );
}
