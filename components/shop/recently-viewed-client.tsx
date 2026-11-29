"use client";

import { History } from "lucide-react";
import { useEffect, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { clearRecentlyViewed } from "@/modules/catalog/products/actions-recently-viewed";
import {
  RECENTLY_VIEWED_COOKIE,
  addViewed,
  RECENTLY_VIEWED_MAX_AGE,
} from "@/modules/catalog/products/recently-viewed-cookie";

/**
 * Anota la ficha abierta en «Vistos recientemente» (RF-33). La cookie la
 * escribe el navegador y no una acción: una acción que toca una cookie hace
 * que Next vuelva a dibujar la página entera.
 */
export function RecordView({ productId }: { productId: string }) {
  useEffect(() => {
    const current = document.cookie
      .split("; ")
      .find((c) => c.startsWith(`${RECENTLY_VIEWED_COOKIE}=`))
      ?.slice(RECENTLY_VIEWED_COOKIE.length + 1);

    // `Lax`, para que viaje al llegar desde un enlace de afuera. Sin `Secure`
    // en desarrollo, donde no hay HTTPS y el navegador la tiraría.
    const secureAttr = location.protocol === "https:" ? "; Secure" : "";
    document.cookie =
      `${RECENTLY_VIEWED_COOKIE}=${addViewed(current, productId)}; Path=/; ` +
      `Max-Age=${RECENTLY_VIEWED_MAX_AGE}; SameSite=Lax${secureAttr}`;
  }, [productId]);

  return null;
}

/** «Borrar historial», sin confirmación: no se pierde nada que costó armar. */
export function ClearRecentlyViewedButton() {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="flex shrink-0 items-center gap-2">
      {error === null ? null : (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      )}
      <Button
        type="button"
        variant="tertiary"
        size="md"
        loading={isPending}
        loadingLabel="Borrando el historial"
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const r = await clearRecentlyViewed({});
            if (!r.ok) setError(r.message);
          });
        }}
      >
        <History aria-hidden />
        Borrar historial
      </Button>
    </div>
  );
}
