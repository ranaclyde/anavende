import type { FieldValues, UseFormSetError } from "react-hook-form";

import type { ActionErr, ActionResult } from "@/lib/action";

type ErrorTree = {
  errors?: string[];
  properties?: Record<string, ErrorTree | undefined>;
  items?: Array<ErrorTree | undefined>;
};

export type FormErrors<C extends string = string> = {
  general: string | null;
  fields: Partial<Record<C, string>>;
  code: string | null;
  details: Record<string, unknown> | null;
};

export const NO_ERRORS: FormErrors = {
  general: null,
  fields: {},
  code: null,
  details: null,
};

/**
 * Aplana el árbol de `treeifyError` a `{ field: mensaje }`: un mensaje por
 * campo.
 */
export function readErrors<C extends string = string>(
  result: Extract<ActionResult<unknown>, { ok: false }>,
): FormErrors<C> {
  const details = result.details ?? null;
  const tree = details?.fields as ErrorTree | undefined;

  const fields: Partial<Record<C, string>> = {};
  for (const [field, value] of Object.entries(tree?.properties ?? {})) {
    const first = value?.errors?.[0];
    if (first) fields[field as C] = first;
  }

  return {
    // Repetido arriba y en el campo parecerían dos problemas distintos.
    general: Object.keys(fields).length ? null : result.message,
    fields,
    code: result.code,
    details,
  };
}

/**
 * Los errores de un objeto anidado (`direccion.street`): `readErrors` aplana
 * un solo nivel.
 */
export function sectionErrors<C extends string = string>(
  result: Extract<ActionResult<unknown>, { ok: false }>,
  section: string,
): Partial<Record<C, string>> {
  const tree = result.details?.fields as ErrorTree | undefined;
  const branch = tree?.properties?.[section] as ErrorTree | undefined;

  const fields: Partial<Record<C, string>> = {};
  for (const [field, value] of Object.entries(branch?.properties ?? {})) {
    const first = value?.errors?.[0];
    if (first) fields[field as C] = first;
  }
  return fields;
}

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
 * `root.server`.
 */
export function applyServerErrors<T extends FieldValues>(
  setError: UseFormSetError<T>,
  result: ActionErr,
): void {
  const tree = result.details?.fields as ErrorTree | undefined;
  const fields = tree ? leaves(tree, "", []) : [];

  fields.forEach(([path, message], index) => {
    setError(
      path as Parameters<UseFormSetError<T>>[0],
      { type: "server", message },
      index === 0 ? { shouldFocus: true } : undefined,
    );
  });

  if (!fields.length) {
    setError("root.server", {
      type: "server",
      message: tree?.errors?.[0] ?? result.message,
    });
  }
}
