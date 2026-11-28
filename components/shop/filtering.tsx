"use client";

import { useLinkStatus } from "next/link";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Mientras el servidor contesta un filtro, la grilla se atenúa y no se cambia
 * por un esqueleto: la lista vieja en pantalla es lo que deja que las
 * tarjetas se deslicen a su lugar nuevo. Cada navegación que filtra avisa acá.
 */

let pendingCount = 0;
const listeners = new Set<() => void>();

function notify() {
  for (const o of listeners) o();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Cuenta una navegación de filtro mientras `pendiente` sea verdadero. */
export function useReportFiltering(pending: boolean) {
  useEffect(() => {
    if (!pending) return;
    pendingCount++;
    notify();
    return () => {
      pendingCount--;
      notify();
    };
  }, [pending]);
}

/**
 * Va adentro de cada `Link` que filtra: `useLinkStatus` solo funciona desde
 * un descendiente del enlace. No dibuja nada.
 */
export function FilterPending() {
  const { pending } = useLinkStatus();
  useReportFiltering(pending);
  return null;
}

/** Se atenúa con retraso, para que una respuesta rápida no la haga parpadear. */
export function PendingGrid({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const filtering = useSyncExternalStore(
    subscribe,
    () => pendingCount > 0,
    () => false,
  );

  return (
    <ul
      aria-busy={filtering || undefined}
      className={cn(
        className,
        // En cada tarjeta y no en la lista: la View Transition de cada una no
        // incluye la opacidad de la lista, y saltaría a opaca antes de moverse.
        "*:transition-opacity *:duration-150",
        filtering && "*:opacity-60 *:delay-150",
      )}
    >
      {children}
    </ul>
  );
}
