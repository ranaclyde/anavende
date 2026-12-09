"use client";

import { Moon, Sun } from "lucide-react";
import { createContext, use, useState } from "react";
import { flushSync } from "react-dom";

import { ScaleFrame, type Theme } from "@/components/ui/scale";
import { THEME_COOKIE, parseTheme } from "@/lib/admin-theme";
import { cn } from "@/lib/utils";

/**
 * Modo oscuro del panel — DR §3.2. Solo existe en /admin: el atributo va en
 * la raíz del panel y no en `<html>`, así que al salir a la tienda se va con
 * ella. No se usa una biblioteca de temas porque escriben en `<html>`.
 */

const ONE_YEAR = 60 * 60 * 24 * 365;

function readThemeCookie(): Theme | null {
  const match = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith(`${THEME_COOKIE}=`));
  return match ? parseTheme(match.slice(THEME_COOKIE.length + 1)) : null;
}

function writeThemeCookie(theme: Theme) {
  const secure = location.protocol === "https:" ? "; secure" : "";
  // Claro es lo que pasa sin cookie: se borra en vez de guardarlo.
  const value = theme === "dark" ? `dark; max-age=${ONE_YEAR}` : "; max-age=0";
  document.cookie = `${THEME_COOKIE}=${value}; path=/admin; samesite=lax${secure}`;
}

const ThemeContext = createContext<{
  theme: Theme;
  toggle: () => void;
} | null>(null);

/** La raíz del panel: la escala densa y el modo elegido (cookie leída en el layout). */
export function AdminFrame({
  initialTheme,
  ...props
}: Omit<React.ComponentProps<typeof ScaleFrame>, "scale" | "theme"> & {
  initialTheme: Theme;
}) {
  // En el cliente manda la cookie: al volver con «Atrás», Next reusa el
  // layout que guardó, con el modo de entonces.
  const [theme, setTheme] = useState<Theme>(() =>
    typeof document === "undefined"
      ? initialTheme
      : (readThemeCookie() ?? initialTheme),
  );

  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    writeThemeCookie(next);

    // Sin transiciones durante el cambio: las de hover de botones y campos
    // los dejaban 150ms en el color anterior, un destello sobre el fondo
    // que ya cambió. Se devuelven cuando el navegador ya pintó el modo nuevo.
    const root = document.documentElement;
    root.setAttribute("data-theme-changing", "");
    flushSync(() => setTheme(next));
    requestAnimationFrame(() =>
      requestAnimationFrame(() => root.removeAttribute("data-theme-changing")),
    );
  };

  return (
    <ThemeContext value={{ theme, toggle }}>
      <ScaleFrame scale="admin" theme={theme} {...props} />
    </ThemeContext>
  );
}

export function ThemeToggle({
  className,
  iconOnly = false,
}: {
  className?: string;
  /** Menú colapsado: la etiqueta se retira entera, no se recorta. */
  iconOnly?: boolean;
}) {
  const context = use(ThemeContext);
  if (!context) throw new Error("ThemeToggle va adentro de AdminFrame");
  const { theme, toggle } = context;
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={isDark}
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
