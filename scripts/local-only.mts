/**
 * Qué cuenta como «el stack local», en un solo lugar. Mira loopback y el
 * puerto de `supabase/config.toml`, no solo el host: por el túnel SSH,
 * producción también se ve como `127.0.0.1`.
 *
 *     EL TÚNEL SSH NUNCA USA EL PUERTO 54322.
 *
 * Si lo usara, esto dejaría pasar los tests contra producción.
 */

/** El de `supabase/config.toml`, `[db] port`. Si cambia allá, cambia acá. */
const LOCAL_STACK_PORT = "54322";

/** El de `supabase/config.toml`, `[api] port`: Storage, Auth y el resto. */
const LOCAL_STACK_API_PORT = "54321";

const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

export function isLocalStack(raw: string): boolean {
  return isLoopbackOnPort(raw, LOCAL_STACK_PORT);
}

/**
 * La API (Storage, Auth) aparte de la base: apuntar bien una no dice nada de
 * la otra.
 */
export function isLocalStackApi(raw: string): boolean {
  return isLoopbackOnPort(raw, LOCAL_STACK_API_PORT);
}

function isLoopbackOnPort(raw: string, port: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  return LOOPBACK.has(url.hostname) && url.port === port;
}

/**
 * Para los mensajes de error: «127.0.0.1:5433». Con `porOmision = ""` no
 * inventa un «:5432» en una URL `https://` que no es de Postgres.
 */
export function whereItPoints(raw: string, defaultPort = "5432"): string {
  try {
    const url = new URL(raw);
    return url.port
      ? `${url.hostname}:${url.port}`
      : defaultPort
        ? `${url.hostname}:${defaultPort}`
        : url.hostname;
  } catch {
    // Nunca `raw`: una clave con `#`, `/` o `?` sin codificar rompe el
    // parseo, y el mensaje la imprimiría entera.
    return "una URL que no se puede leer";
  }
}
