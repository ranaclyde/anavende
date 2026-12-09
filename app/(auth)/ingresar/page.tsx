import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/shop/login-form";
import { getSession } from "@/lib/session";
import { readWhatsappNumber } from "@/modules/settings/queries";
import { availableProviders } from "@/modules/users/providers";

export const metadata: Metadata = { title: "Ingresar" };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ volver?: string }>;
}) {
  const [session, { volver: returnTo }] = await Promise.all([
    getSession(),
    searchParams,
  ]);

  // Una identidad sin perfil (falló el alta de Google) ve el formulario: el
  // próximo ingreso con Google lo crea (§13.4).
  if (session) redirect("/mi-cuenta");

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
