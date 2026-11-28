"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";

const PREFIX = "anavende:borrador:";

/**
 * Subirlo si cambian los campos: los borradores viejos se ignoran en vez de
 * reponerse a medias.
 */
const FORMAT = 1;

/**
 * Lo escrito en un formulario sobrevive a una recarga, por ejemplo la que
 * pide un despliegue. Se guarda una vez en `pagehide`, no en cada tecla, en
 * `sessionStorage` (solo esta pestaña) y se consume al leerlo. `descartar` se
 * llama al guardar bien.
 */
export function useDraft<T>({
  key,
  hasChanges,
  read,
  restore,
}: {
  /** Única por formulario y por registro: `producto:nuevo`, `producto:<id>`. */
  key: string;
  hasChanges: boolean;
  read: () => T;
  restore: (data: T) => void;
}): { recovered: boolean; discard: () => void } {
  const [recovered, setRecovered] = useState(false);
  const discarded = useRef(false);
  const storageKey = PREFIX + key;

  const onMount = useEffectEvent(() => {
    let data: T | null = null;
    try {
      const raw = sessionStorage.getItem(storageKey);
      sessionStorage.removeItem(storageKey);
      const saved = raw
        ? (JSON.parse(raw) as { formato?: number; datos?: T })
        : null;
      if (saved?.formato === FORMAT && saved.datos) {
        data = saved.datos;
      }
    } catch {
      // Sin almacenamiento (modo privado, bloqueado).
    }
    if (data === null) return;
    restore(data);
    setRecovered(true);
  });

  const onLeave = useEffectEvent(() => {
    try {
      if (hasChanges && !discarded.current) {
        sessionStorage.setItem(
          storageKey,
          JSON.stringify({ formato: FORMAT, datos: read() }),
        );
      } else {
        sessionStorage.removeItem(storageKey);
      }
    } catch {
      // Lleno o bloqueado: se pierde lo escrito.
    }
  });

  // Se repone después de montar: leer `sessionStorage` en el estado inicial
  // haría que el cliente hidrate otra cosa que lo que mandó el servidor.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    onMount();
  }, [storageKey]);

  useEffect(() => {
    const save = () => onLeave();
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, []);

  return {
    recovered,
    discard: () => {
      discarded.current = true;
      try {
        sessionStorage.removeItem(storageKey);
      } catch {
        // Nada que limpiar si no hay almacenamiento.
      }
    },
  };
}
