import { eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { userProfiles } from "@/db/schema";

// Lo llama `lib/supabase/proxy.ts` en cada pedido: se mira primero la ruta,
// después el interruptor (recordado unos segundos) y recién al final el rol.
//
// Sin `server-only`, como `db/index.ts`: lo importa `proxy.ts`, que no es un
// Server Component.

/**
 * Lo que pasa siempre, con la tienda abierta o cerrada:
 *
 *   · `/ingresar`, `/recuperar`, `/completar-perfil`, `/error` — sin ellos, una
 *     administradora deslogueada no podría volver a entrar. `/registro` no.
 *   · `/api` — enlaces de los emails y `/api/salud`: un 503 ahí y Coolify marca
 *     el contenedor enfermo.
 *   · `/emails` — si GoTrue recibe un 503 al bajar las plantillas, manda las de
 *     Supabase, en inglés, sin avisar.
 *   · `/marca` — el logo de los emails lo baja el proxy de imágenes de Gmail.
 */
const ALWAYS_ALLOWED = [
  "/admin",
  "/ingresar",
  "/recuperar",
  "/completar-perfil",
  "/error",
  "/api",
  "/emails",
  "/marca",
  "/mantenimiento",
] as const;

/** Prefijo de segmento, no de texto: `/apiarios` no es `/api`. */
export function isAlwaysAllowed(pathname: string): boolean {
  return ALWAYS_ALLOWED.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/** Con un 503 Google no desindexa; con un 200 la tomaría por todo el sitio. */
export const RETRY_AFTER_SECONDS = 3600;

const CACHE_TTL_MS = 5_000;

/**
 * En el global y no en el módulo, como la conexión (`db/index.ts`): el proxy y
 * las páginas son dos compilaciones con dos copias de este archivo.
 */
declare global {
  var __anavendeMaintenance:
    { enabled: boolean; expiresAt: number } | undefined;
}

export async function isInMaintenance(): Promise<boolean> {
  const now = Date.now();
  const cached = globalThis.__anavendeMaintenance;
  if (cached && cached.expiresAt > now) return cached.enabled;

  try {
    const [row] = await db.execute<{ enabled: boolean }>(sql`
      SELECT maintenance_mode AS enabled FROM site_settings WHERE id = 1
    `);
    const enabled = row?.enabled ?? false;
    globalThis.__anavendeMaintenance = {
      enabled,
      expiresAt: now + CACHE_TTL_MS,
    };
    return enabled;
  } catch (error) {
    // Sin base, lo último que se supo, y si no, abierta: un corte de la red no
    // puede cerrar la tienda.
    console.error("[mantenimiento] No se pudo leer el interruptor.", error);
    return cached?.enabled ?? false;
  }
}

/** Si no se olvida, quien lo prende vería la tienda abierta unos segundos. */
export function forgetMaintenanceSwitch(): void {
  globalThis.__anavendeMaintenance = undefined;
}

/**
 * Admin y no bloqueada (RF-27). De la base y no del token: el rol no viaja en
 * el JWT. Si la consulta falla, no: ante la duda un permiso no se da.
 */
export async function canSeeClosedShop(userId: string): Promise<boolean> {
  try {
    const [profile] = await db
      .select({ role: userProfiles.role, isBanned: userProfiles.isBanned })
      .from(userProfiles)
      .where(eq(userProfiles.id, userId))
      .limit(1);
    return profile?.role === "admin" && !profile.isBanned;
  } catch (error) {
    console.error("[mantenimiento] No se pudo leer el rol.", error);
    return false;
  }
}

/** Con la tienda cerrada solo entran administradoras (los dos ingresos). */
export async function isShopClosedFor(userId: string): Promise<boolean> {
  if (!(await isInMaintenance())) return false;
  return !(await canSeeClosedShop(userId));
}
