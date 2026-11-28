"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";

import { createPreference } from "@/lib/local-preference";
import { cn } from "@/lib/utils";

/**
 * Modo oscuro del panel — DR §3.2. Solo existe en /admin: no se usa una
 * biblioteca de temas porque escriben en `<html>` y se quedan pegadas al
 * salir del panel. Un atributo se pone al entrar y se saca al irse.
 */

const KEY = "anavende:admin-theme";
const preference = createPreference(KEY);

export type Theme = "light" | "dark";

/**
 * Corre antes de pintar, para que el panel no aparezca claro y salte a
 * oscuro: un efecto de React ya llega tarde.
 */
export const themeScript = `
try {
  var t = localStorage.getItem(${JSON.stringify(KEY)});
  if (t === "dark") document.documentElement.setAttribute("data-theme", "dark");
} catch (e) {}
`;

function apply(theme: Theme) {
  if (theme === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
}

export function ThemeToggle({
  className,
  iconOnly = false,
}: {
  className?: string;
  /** Menú colapsado: la etiqueta se retira entera, no se recorta. */
  iconOnly?: boolean;
}) {
  // `null` en el servidor y en la hidratación: todavía no se sabe qué eligió
  // la persona. Con el almacenamiento bloqueado se queda en claro.
  const theme = useSyncExternalStore<Theme | null>(
    preference.subscribe,
    () => (preference.read() === "dark" ? "dark" : "light"),
    () => null,
  );

  // Se aplica, no solo se recuerda: volver al panel desde la tienda es una
  // navegación de cliente y el script de arriba no vuelve a correr.
  useEffect(() => {
    if (theme !== null) apply(theme);
  }, [theme]);

  // Al salir del panel se retira, o la tienda hereda el modo oscuro.
  useEffect(
    () => () => document.documentElement.removeAttribute("data-theme"),
    [],
  );

  const toggle = () => {
    preference.write(theme === "dark" ? "light" : "dark");
  };

  // Hasta saber qué eligió la persona no se dibuja el estado.
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={theme === null ? undefined : isDark}
      title={iconOnly ? (isDark ? "Modo oscuro" : "Modo claro") : undefined}
      className={cn(
        "flex h-9 max-md:h-11 items-center gap-2 rounded-panel-control px-2.5",
        "text-body-sm text-ink-secondary transition-colors duration-150",
        "hover:bg-surface-sunken hover:text-ink",
        iconOnly && "justify-center px-0",
        className,
      )}
    >
      {isDark ? (
        <Moon aria-hidden className="size-4 shrink-0" />
      ) : (
        <Sun aria-hidden className="size-4 shrink-0" />
      )}
      {iconOnly ? (
        <span className="sr-only">{isDark ? "Modo oscuro" : "Modo claro"}</span>
      ) : (
        <span className="truncate">
          {isDark ? "Modo oscuro" : "Modo claro"}
        </span>
      )}
    </button>
  );
}
