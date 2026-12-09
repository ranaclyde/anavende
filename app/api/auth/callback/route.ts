import * as Sentry from "@sentry/nextjs";
import { NextResponse, type NextRequest } from "next/server";

import { internalRedirectTarget } from "@/lib/redirect-target";
import { getSiteUrl } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { needsProfile } from "@/lib/session";
import { WELCOME_COOKIE, WELCOME_COOKIE_MAX_AGE_S } from "@/lib/welcome";
import { isShopClosedFor } from "@/modules/settings/maintenance";
import {
  createGoogleProfile,
  storeGoogleProfile,
} from "@/modules/users/google-profile";

// Callback de OAuth (§13.4): GoTrue ya creó la identidad antes de llegar
// acá, así que el perfil se crea DESPUÉS, sin pantalla aparte.

/**
 * Creada en este mismo ingreso: una cuenta sin perfil de antes no la borra
 * este camino.
 */
function isRecent(createdAt: string): boolean {
  return Date.now() - new Date(createdAt).getTime() < 10 * 60_000;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);

  // De la configuración y no de `request.url`: detrás del proxy, esa
  // dirección es `0.0.0.0:3000`.
  const origin = getSiteUrl();
  const code = searchParams.get("code");
  const rawReturnTo = searchParams.get("volver");

  // Solo destinos internos: un `volver` con host lo convertiría en un
  // redirector abierto.
  const returnTo = internalRedirectTarget(rawReturnTo) ?? "/";

  if (!code) {
    return NextResponse.redirect(`${origin}/error?motivo=enlace-invalido`);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    // Supabase rechaza la vinculación si el email de la cuenta original no
    // está verificado: es la protección contra apropiación (RF-06).
    return NextResponse.redirect(
      `${origin}/error?motivo=vinculacion-rechazada`,
    );
  }

  const { session } = data;
  const missingProfile = await needsProfile();

  // Con la tienda cerrada solo entran las administradoras. GoTrue ya creó la
  // cuenta, así que si es nueva se borra para no dejarla a medias.
  if (await isShopClosedFor(session.user.id)) {
    await supabase.auth.signOut();
    if (missingProfile && isRecent(session.user.created_at)) {
      const { error: deleteError } =
        await createServiceClient().auth.admin.deleteUser(session.user.id);
      if (deleteError) {
        Sentry.captureException(deleteError, {
          tags: { capa: "auth-callback", paso: "tienda-cerrada" },
        });
      }
    }
    return NextResponse.redirect(`${origin}/mantenimiento`);
  }

  if (!missingProfile) {
    return NextResponse.redirect(`${origin}${returnTo}`);
  }

  // Ahora o nunca: `provider_token` solo viene en este intercambio.
  if (
    session.user.app_metadata.provider === "google" &&
    session.provider_token
  ) {
    await storeGoogleProfile(session.user.id, session.provider_token);
  }

  try {
    const metadata = session.user.user_metadata as
      { full_name?: string; name?: string } | undefined;
    await createGoogleProfile({
      id: session.user.id,
      email: session.user.email ?? "",
      fullName: metadata?.full_name ?? metadata?.name ?? null,
    });
  } catch (profileError) {
    Sentry.captureException(profileError, {
      tags: { capa: "auth-callback", paso: "alta-google" },
    });
    // Sin perfil no se opera: se cierra la sesión y el próximo ingreso con
    // Google lo intenta de nuevo.
    await supabase.auth.signOut();
    return NextResponse.redirect(`${origin}/error?motivo=alta-fallida`);
  }

  const response = NextResponse.redirect(`${origin}${returnTo}`);
  response.cookies.set(WELCOME_COOKIE, "1", {
    path: "/",
    maxAge: WELCOME_COOKIE_MAX_AGE_S,
    sameSite: "lax",
    secure: origin.startsWith("https://"),
  });
  return response;
}
