import type { ZxcvbnFactory } from "@zxcvbn-ts/core";
import type {
  FieldErrors,
  FieldPath,
  FieldValues,
  Resolver,
} from "react-hook-form";

export type PasswordLevel = "weak" | "strong" | "very-strong";

export const MIN_PASSWORD_LENGTH = 8;

export const WEAK_PASSWORD_MESSAGE = "Elegí una contraseña más segura.";

/** Lo que espera el envío al medidor antes de seguir sin él. */
export const STRENGTH_TIMEOUT_MS = 3000;

/** Palabras de la tienda que nadie debería usar de contraseña. */
const SHOP_WORDS = ["anavende", "ana vende"];

let loading: Promise<ZxcvbnFactory> | null = null;

/**
 * Los diccionarios pesan: se traen la primera vez que hacen falta, en un
 * trozo aparte del bundle. Si la carga falla, la próxima vez se reintenta.
 */
export function loadStrength(): Promise<ZxcvbnFactory> {
  loading ??= (async () => {
    const [{ ZxcvbnFactory }, common, es] = await Promise.all([
      import("@zxcvbn-ts/core"),
      import("@zxcvbn-ts/language-common"),
      import("@zxcvbn-ts/language-es-es"),
    ]);
    return new ZxcvbnFactory({
      graphs: common.adjacencyGraphs,
      dictionary: {
        ...common.dictionary,
        ...es.dictionary,
        shop: SHOP_WORDS,
      },
      useLevenshteinDistance: true,
    });
  })().catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}

/**
 * Menos de 8 o puntaje de 0 a 2 es débil; 3, segura; 4, muy segura.
 * `missing` dice cuántos caracteres faltan para llegar a 8.
 */
export async function rate(
  password: string,
  userInputs: string[] = [],
): Promise<{ level: PasswordLevel; missing: number }> {
  // Contado como Zod y GoTrue, para no frenar lo que ellos aceptan.
  const missing = Math.max(0, MIN_PASSWORD_LENGTH - password.length);
  if (missing > 0) return { level: "weak", missing };

  const zxcvbn = await loadStrength();
  const { score } = zxcvbn.check(password, words(userInputs));
  const level = score >= 4 ? "very-strong" : score === 3 ? "strong" : "weak";
  return { level, missing };
}

/** Un email o un nombre compuesto se comparan por partes: `rosa.perez@…` da `rosa` y `perez` */
function words(inputs: string[]): string[] {
  return inputs.flatMap((input) =>
    input
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length >= 3),
  );
}

/**
 * Suma al resolver del formulario el rechazo de una contraseña débil. Si el
 * medidor no carga, o tarda más de `STRENGTH_TIMEOUT_MS`, no bloquea: manda
 * GoTrue, que es la regla de verdad.
 */
export function withStrongPassword<TIn extends FieldValues, TContext, TOut>(
  resolver: Resolver<TIn, TContext, TOut>,
  field: FieldPath<TIn>,
  userInputs?: (values: TIn) => string[],
): Resolver<TIn, TContext, TOut> {
  return async (values, context, options) => {
    const result = await resolver(values, context, options);
    if (field in result.errors) return result;

    const password = String(values[field] ?? "");
    let level: PasswordLevel;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      ({ level } = await Promise.race([
        rate(password, userInputs?.(values) ?? []),
        new Promise<never>((_, reject) => {
          timer = setTimeout(reject, STRENGTH_TIMEOUT_MS);
        }),
      ]));
    } catch {
      return result;
    } finally {
      clearTimeout(timer);
    }
    if (level !== "weak") return result;

    return {
      values: {},
      errors: {
        ...result.errors,
        [field]: { type: "weak", message: WEAK_PASSWORD_MESSAGE },
      } as FieldErrors<TIn>,
    };
  };
}
