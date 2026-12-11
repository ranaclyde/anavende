import type { FieldValues, UseFormSetError } from "react-hook-form";

import type { ActionErr } from "@/lib/action";

type ErrorTree = {
  errors?: string[];
  properties?: Record<string, ErrorTree | undefined>;
  items?: Array<ErrorTree | undefined>;
};

/** Las hojas del árbol de `treeifyError`, con la ruta en puntos de react-hook-form. */
function leaves(
  tree: ErrorTree,
  prefix: string,
  out: Array<[string, string]>,
): Array<[string, string]> {
  const first = tree.errors?.[0];
  if (prefix && first) out.push([prefix, first]);

  for (const [key, child] of Object.entries(tree.properties ?? {})) {
    if (child) leaves(child, prefix ? `${prefix}.${key}` : key, out);
  }
  tree.items?.forEach((child, index) => {
    if (child) leaves(child, prefix ? `${prefix}.${index}` : `${index}`, out);
  });
  return out;
}

/**
 * Los errores de una Server Action, en el formulario (TS §6.4): cada campo en
 * el suyo, el primero con foco; si ninguno es de un campo, arriba, en
 * `root.server`. `shown` dice qué rutas tienen un campo en pantalla: el error
 * de una que no lo tiene (una dirección guardada, un renglón que es estado
 * local) también sale arriba, para que no se pierda.
 */
export function applyServerErrors<T extends FieldValues>(
  setError: UseFormSetError<T>,
  result: ActionErr,
  shown: (path: string) => boolean = () => true,
): void {
  const tree = result.details?.fields as ErrorTree | undefined;
  const all = tree ? leaves(tree, "", []) : [];
  const fields = all.filter(([path]) => shown(path));
  const hidden = all.find(([path]) => !shown(path));

  fields.forEach(([path, message], index) => {
    setError(
      path as Parameters<UseFormSetError<T>>[0],
      { type: "server", message },
      index === 0 ? { shouldFocus: true } : undefined,
    );
  });

  if (hidden) {
    setError("root.server", { type: "server", message: hidden[1] });
  } else if (!fields.length) {
    setError("root.server", {
      type: "server",
      message: tree?.errors?.[0] ?? result.message,
    });
  }
}
