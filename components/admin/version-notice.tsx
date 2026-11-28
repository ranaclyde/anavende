"use client";

import { useEffect } from "react";

import { avisarVersionNueva } from "@/components/ui/aviso";

/** Cada cuánto se pregunta con la pestaña a la vista. */
const EVERY = 2 * 60 * 1000;

/** Volver a la pestaña dos veces seguidas no son dos preguntas. */
const BREATHING_ROOM = 15 * 1000;

/**
 * Avisa que hubo un despliegue mientras el panel estaba abierto: las Server
 * Actions de esta página ya no existen y el próximo «Guardar» va a fallar. El
 * aviso no se va hasta recargar. Sin `version`, o en desarrollo, no se arma.
 */
export function VersionNotice({ version }: { version: string | null }) {
  useEffect(() => {
    if (!version || process.env.NODE_ENV !== "production") return;

    let notified = false;
    let last = 0;

    async function check() {
      if (notified || document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - last < BREATHING_ROOM) return;
      last = now;

      try {
        const response = await fetch("/api/salud", { cache: "no-store" });
        if (!response.ok) return;
        const { version: current } = (await response.json()) as {
          version?: unknown;
        };
        // Solo una versión distinta cuenta. Un servidor que no contesta, o
        // que contesta sin versión, no dice que haya otra.
        if (typeof current === "string" && current !== version) {
          notified = true;
          avisarVersionNueva();
        }
      } catch {
        // Sin red o con el servidor reiniciando: se vuelve a preguntar después.
      }
    }

    const interval = window.setInterval(check, EVERY);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [version]);

  return null;
}
