"use client";

import { useEffect } from "react";
import { useOffline } from "next/offline";

import { dismissOffline, notifyOffline } from "@/components/ui/notice";

/**
 * Mientras no hay red: el aviso «Sin conexión», y salir de la página pide
 * confirmar, porque lo que espera para mandarse se perdería (TS §6.5).
 */
export function OfflineNotice() {
  const offline = useOffline();

  useEffect(() => {
    if (!offline) return;

    notifyOffline();
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);

    return () => {
      window.removeEventListener("beforeunload", ask);
      dismissOffline();
    };
  }, [offline]);

  return null;
}
