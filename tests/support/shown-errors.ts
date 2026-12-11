import type { ActionErr } from "@/lib/action";
import { applyServerErrors } from "@/lib/form";

/**
 * Dónde mostraría el formulario cada error de una acción, como lo reparte
 * `applyServerErrors`: `{ ruta: mensaje }`, y lo general en `root.server`.
 */
export function shownErrors(r: ActionErr): Record<string, string> {
  const shown: Record<string, string> = {};
  applyServerErrors((path, error) => {
    shown[path] = error.message ?? "";
  }, r);
  return shown;
}
