"use client";

import { type ReactNode, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { GoogleIcon } from "@/components/ui/google-icon";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import type { SocialProvider } from "@/modules/users/providers";

/**
 * Ingreso con proveedores sociales (RF-06), en registro e ingreso: para el
 * proveedor son la misma operación. Supabase vincula por email solo si está
 * verificado. Sin ninguno prendido en GoTrue no se muestra nada.
 */

const PROVIDER_NAMES: Record<SocialProvider, string> = {
  google: "Google",
  facebook: "Facebook",
};

/**
 * En sus colores. Facebook va sin logo: el de `iconos-de-redes.tsx` está en
 * `currentColor`, y acá tendría que ser el azul de la marca.
 */
const LOGOS: Partial<Record<SocialProvider, ReactNode>> = {
  google: <GoogleIcon />,
};

export function SocialProviderButtons({
  returnTo,
  mode,
  available,
}: {
  returnTo?: string;
  mode: "ingreso" | "registro";
  /** Los que GoTrue tiene prendidos, en orden. */
  available: readonly SocialProvider[];
}) {
  const [isPending, startTransition] = useTransition();
  const [pendingProvider, setPendingProvider] = useState<SocialProvider | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  if (available.length === 0) return null;

  const signInWith = (provider: SocialProvider) => {
    setError(null);
    setPendingProvider(provider);
    startTransition(async () => {
      const supabase = createClient();
      const callbackUrl = new URL("/api/auth/callback", window.location.origin);
      if (returnTo) callbackUrl.searchParams.set("volver", returnTo);

      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: callbackUrl.toString() },
      });

      if (error) {
        setPendingProvider(null);
        setError("No pudimos abrir ese ingreso. Probá de nuevo en un momento.");
      }
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div
        className={cn("grid gap-2", available.length > 1 && "sm:grid-cols-2")}
      >
        {available.map((id) => (
          <Button
            key={id}
            type="button"
            variant="secondary"
            size="lg"
            loading={isPending && pendingProvider === id}
            loadingLabel={`Abriendo ${PROVIDER_NAMES[id]}`}
            onClick={() => signInWith(id)}
          >
            {LOGOS[id]}
            {mode === "registro" ? "Seguir con" : "Entrar con"}{" "}
            {PROVIDER_NAMES[id]}
          </Button>
        ))}
      </div>

      <FieldError>{error}</FieldError>

      <div
        className={cn(
          "flex items-center gap-3 text-caption text-ink-secondary",
          "before:h-px before:flex-1 before:bg-border",
          "after:h-px after:flex-1 after:bg-border",
        )}
      >
        o con tu email
      </div>
    </div>
  );
}
