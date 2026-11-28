import "server-only";

/**
 * Los ingresos sociales prendidos se le preguntan a GoTrue, que guarda las
 * credenciales (TECHNICAL-SPEC §18): una lista propia acá se desincronizaría.
 * Si GoTrue no contesta, ninguno: el email sigue andando.
 */

export const SOCIAL_PROVIDERS = ["google", "facebook"] as const;

export type SocialProvider = (typeof SOCIAL_PROVIDERS)[number];

const CACHE_TTL_S = 300;

export async function availableProviders(): Promise<SocialProvider[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return [];

  try {
    const response = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: key },
      next: { revalidate: CACHE_TTL_S },
      signal: AbortSignal.timeout(3_000),
    });
    if (!response.ok) throw new Error(`GoTrue respondió ${response.status}`);

    const { external } = (await response.json()) as {
      external?: Partial<Record<string, boolean>>;
    };
    return SOCIAL_PROVIDERS.filter((id) => external?.[id] === true);
  } catch (error) {
    console.error(
      "[proveedores] No se pudo leer la configuración de GoTrue.",
      error,
    );
    return [];
  }
}
