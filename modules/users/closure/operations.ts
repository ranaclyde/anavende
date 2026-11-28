import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { domainError } from "@/lib/errors";

// El comprador pide y la administradora ejecuta (§13.5b). Todo recibe el
// `userId` de la sesión (§13.8).

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type ActiveOrder = { orderNumber: number };

async function activeOrdersOf(
  executor: Tx | typeof db,
  userId: string,
): Promise<ActiveOrder[]> {
  return [
    ...(await executor.execute<ActiveOrder>(sql`
      SELECT order_number AS "orderNumber"
        FROM orders
       WHERE user_id = ${userId} AND status = 'activa'
       ORDER BY created_at, id`)),
  ];
}

export function activeOrders(userId: string): Promise<ActiveOrder[]> {
  return activeOrdersOf(db, userId);
}

function list(orders: ActiveOrder[]): string {
  const names = orders.map((o) => `la #${o.orderNumber}`);
  return names.length > 1
    ? `${names.slice(0, -1).join(", ")} y ${names.at(-1)}`
    : names[0];
}

export function activeOrdersMessage(orders: ActiveOrder[]): string {
  const howMany =
    orders.length === 1
      ? "Tenés 1 orden activa"
      : `Tenés ${orders.length} órdenes activas`;
  return `${howMany} (${list(orders)}). Podés cancelarla${orders.length === 1 ? "" : "s"} desde «Mis compras» o esperar a que se finalice${orders.length === 1 ? "" : "n"}, y después pedir la baja.`;
}

/**
 * Bloquea al comprador mientras cuenta sus órdenes activas: si no, una orden
 * confirmada en paralelo entraría después de contar. `NO KEY` no frena a quien
 * inserte un carrito o un favorito. Pedirla dos veces no pisa el motivo.
 */
export async function requestAccountClosure(
  userId: string,
  reason: string,
): Promise<{ requestedOn: string }> {
  // `requestedOn` es texto: con SQL crudo, el driver no convierte las fechas.
  return db.transaction(async (tx) => {
    const [profile] = await tx.execute<{
      role: string;
      requestedOn: string | null;
    }>(sql`
      SELECT role, closure_requested_at AS "requestedOn"
        FROM user_profiles
       WHERE id = ${userId}
         FOR NO KEY UPDATE`);

    if (!profile) throw domainError("NOT_FOUND");
    if (profile.role !== "customer") {
      throw domainError("FORBIDDEN", {
        message: "Una cuenta de administradora no se da de baja desde acá.",
      });
    }
    if (profile.requestedOn) return { requestedOn: profile.requestedOn };

    const active = await activeOrdersOf(tx, userId);
    if (active.length > 0) {
      throw domainError("ACCOUNT_HAS_ACTIVE_ORDERS", {
        message: activeOrdersMessage(active),
        orders: active.map((o) => o.orderNumber),
      });
    }

    const [row] = await tx.execute<{ requestedOn: string }>(sql`
      UPDATE user_profiles
         SET closure_requested_at = now(),
             closure_reason       = ${reason},
             updated_at           = now()
       WHERE id = ${userId}
      RETURNING closure_requested_at AS "requestedOn"`);

    return { requestedOn: row.requestedOn };
  });
}

/**
 * El `closed_at IS NULL` es toda la regla que impide que alguien dado de baja
 * se reabra la cuenta solo: el envoltorio deja pasar esta acción, y el token
 * emitido sigue sirviendo hasta la próxima ruta privada (§13.3).
 */
export async function withdrawClosure(
  userId: string,
): Promise<{ withdrawn: boolean }> {
  const rows = [
    ...(await db.execute<{ id: string }>(sql`
      UPDATE user_profiles
         SET closure_requested_at = NULL,
             closure_reason       = NULL,
             updated_at           = now()
       WHERE id = ${userId}
         AND closure_requested_at IS NOT NULL
         AND closed_at IS NULL
      RETURNING id`)),
  ];
  return { withdrawn: rows.length > 0 };
}

export async function countPendingClosures(): Promise<number> {
  const [row] = await db.execute<{ n: number }>(sql`
    SELECT count(*)::int AS n
      FROM user_profiles
     WHERE closure_requested_at IS NOT NULL AND closed_at IS NULL`);
  return row.n;
}
