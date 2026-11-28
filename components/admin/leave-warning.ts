"use client";

import { useEffect } from "react";

/**
 * Pide confirmación antes de cerrar o recargar la pestaña con cambios sin
 * guardar. El texto lo pone el navegador. No cubre los enlaces del panel, que
 * navegan sin recargar.
 */
export function useLeaveWarning(hasChanges: boolean): void {
  useEffect(() => {
    if (!hasChanges) return;
    const notify = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", notify);
    return () => window.removeEventListener("beforeunload", notify);
  }, [hasChanges]);
}
