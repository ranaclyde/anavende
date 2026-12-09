import type { Theme } from "@/components/ui/scale";

/**
 * Modo oscuro del panel (DR §3.2), en una cookie y no en `localStorage`: así
 * el servidor lo lee y el panel llega oscuro en el HTML, sin un `<script>`
 * que corra antes de pintar. `path=/admin`: la tienda no la recibe.
 */
export const THEME_COOKIE = "anavende-admin-theme";

export function parseTheme(value: string | undefined): Theme {
  return value === "dark" ? "dark" : "light";
}
