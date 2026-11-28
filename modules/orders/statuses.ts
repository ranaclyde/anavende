import "server-only";

import { sql } from "drizzle-orm";

import { domainError } from "@/lib/errors";
import { release, sell, type Transaction } from "@/modules/stock/operations";

/**
 * Máquina de estados de la orden (RF-13, RF-23): `activa` pasa a `finalizada`
 * o a `cancelada`, y de ahí no sale.
 *
 * La transición es un `UPDATE` condicional sobre el estado y va antes de mover
 * el stock: de dos «Finalizar» simultáneos gana uno y el otro corta antes de
 * tocar el stock. Con `SELECT` + `UPDATE` los dos pasarían y se descontaría dos veces.
 */

export type OrderStatus = "activa" | "finalizada" | "cancelada";

/** Se exporta para que la vista decida qué botones mostrar sin repetir la regla. */
export const TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  activa: ["finalizada", "cancelada"],
  finalizada: [],
  cancelada: [],
};

export function isTransitionAllowed(
  from: OrderStatus,
  to: OrderStatus,
): boolean {
  return TRANSITIONS[from].includes(to);
}

type OrderLine = {
  variantId: string | null;
  quantity: number;
};

/** Ordenados por `variant_id` para evitar *deadlocks* (TECHNICAL-SPEC §8.3). */
async function orderLines(
  tx: Transaction,
  orderId: string,
): Promise<OrderLine[]> {
  return [
    ...(await tx.execute<OrderLine>(sql`
      SELECT variant_id AS "variantId", quantity
        FROM order_items
       WHERE order_id = ${orderId}
       ORDER BY variant_id`)),
  ];
}

/** Cambia el estado y escribe el historial; devuelve los ítems ya ordenados. */
async function transition(
  tx: Transaction,
  args: {
    orderId: string;
    to: Exclude<OrderStatus, "activa">;
    actorUserId?: string | null;
    reason?: string | null;
  },
): Promise<OrderLine[]> {
  const timestampSet =
    args.to === "finalizada"
      ? sql`finalized_at = now()`
      : sql`cancelled_at = now()`;

  const rows = await tx.execute<{ from: OrderStatus }>(sql`
    UPDATE orders
       SET status = ${args.to},
           ${timestampSet},
           updated_at = now()
     WHERE id = ${args.orderId}
       AND status = 'activa'
    RETURNING 'activa'::text AS "from"`);

  if (rows.length === 0) {
    // Cero filas no distingue «no existe» de «ya no está activa».
    const [current] = await tx.execute<{ status: OrderStatus }>(sql`
      SELECT status FROM orders WHERE id = ${args.orderId}`);

    if (!current) throw domainError("NOT_FOUND");

    throw domainError("INVALID_ORDER_STATE", {
      currentStatus: current.status,
      attempted: args.to,
    });
  }

  await tx.execute(sql`
    INSERT INTO order_status_history
      (order_id, from_status, to_status, reason, actor_user_id)
    VALUES
      (${args.orderId}, 'activa', ${args.to},
       ${args.reason ?? null}, ${args.actorUserId ?? null})`);

  return orderLines(tx, args.orderId);
}

/** Descuenta el stock real y suelta la reserva. Sólo la administradora. */
export async function finalizeOrder(
  tx: Transaction,
  args: {
    orderId: string;
    actorUserId?: string | null;
    reason?: string | null;
  },
): Promise<void> {
  const items = await transition(tx, { ...args, to: "finalizada" });

  for (const item of items) {
    // Variante borrada: el ítem queda con `variant_id` NULL y no hay contador.
    if (!item.variantId) continue;

    await sell(tx, {
      variantId: item.variantId,
      quantity: item.quantity,
      orderId: args.orderId,
      actorUserId: args.actorUserId,
      note: "Orden finalizada",
    });
  }
}

/**
 * Suelta la reserva sin tocar el stock real. La dispara la administradora o el
 * comprador (RF-07); el permiso lo resuelve la capa de acciones.
 */
export async function cancelOrder(
  tx: Transaction,
  args: {
    orderId: string;
    actorUserId?: string | null;
    reason?: string | null;
  },
): Promise<void> {
  const items = await transition(tx, { ...args, to: "cancelada" });

  for (const item of items) {
    if (!item.variantId) continue;

    await release(tx, {
      variantId: item.variantId,
      quantity: item.quantity,
      orderId: args.orderId,
      actorUserId: args.actorUserId,
      note: "Orden cancelada",
    });
  }
}
