import { sql } from "drizzle-orm";

import { db } from "@/db";

import { createVariant } from "../support/catalog";

/**
 * Siempre `origin = 'manual'`: una orden web exige usuario (CHECK
 * `web_order_has_user`), y la máquina de estados no mira el origen.
 */

const created: string[] = [];

export type OrderItemInput = {
  variantId: string;
  quantity: number;
  unitPrice?: string;
};

export type TestOrder = {
  orderId: string;
  items: OrderItemInput[];
};

/** No toca los contadores: la reserva se arma antes, con `createVariant`. */
export async function createActiveOrder(
  items: readonly OrderItemInput[],
): Promise<TestOrder> {
  const [order] = await db.execute<{ id: string }>(sql`
    INSERT INTO orders (origin, status, customer_name, customer_phone)
    VALUES ('manual', 'activa', 'Cliente de prueba', '+5491100000000')
    RETURNING id`);
  created.push(order.id);

  for (const item of items) {
    await db.execute(sql`
      INSERT INTO order_items
        (order_id, variant_id, product_name, brand_name, unit_price, quantity)
      VALUES
        (${order.id}, ${item.variantId}, 'Producto de prueba', 'Marca de prueba',
         ${item.unitPrice ?? "1000.00"}, ${item.quantity})`);
  }

  await db.execute(sql`
    INSERT INTO order_status_history (order_id, from_status, to_status)
    VALUES (${order.id}, NULL, 'activa')`);

  return { orderId: order.id, items: [...items] };
}

export async function createSingleItemOrder(stock: {
  total: number;
  quantity: number;
}): Promise<{ orderId: string; variantId: string }> {
  const { variantId } = await createVariant({
    total: stock.total,
    reserved: stock.quantity,
  });
  const { orderId } = await createActiveOrder([
    { variantId, quantity: stock.quantity },
  ]);
  return { orderId, variantId };
}

/** Las fechas vuelven como texto: con SQL crudo el driver no las convierte. */
export async function readOrderStatus(orderId: string): Promise<{
  status: string;
  finalizedAt: string | null;
  cancelledAt: string | null;
}> {
  const [row] = await db.execute<{
    status: string;
    finalizedAt: string | null;
    cancelledAt: string | null;
  }>(sql`
    SELECT status,
           finalized_at AS "finalizedAt",
           cancelled_at AS "cancelledAt"
      FROM orders WHERE id = ${orderId}`);
  return row;
}

export async function readOrderRows(
  orderId: string,
): Promise<{ id: string; variantId: string | null; quantity: number }[]> {
  return [
    ...(await db.execute<{
      id: string;
      variantId: string | null;
      quantity: number;
    }>(sql`
      SELECT id, variant_id AS "variantId", quantity
        FROM order_items
       WHERE order_id = ${orderId}
       ORDER BY created_at, id`)),
  ];
}

export async function readOrderTotal(orderId: string): Promise<string> {
  const [row] = await db.execute<{ total: string }>(sql`
    SELECT total FROM orders WHERE id = ${orderId}`);
  return row.total;
}

export type HistoryEntry = {
  fromStatus: string | null;
  toStatus: string;
  reason: string | null;
  actorUserId: string | null;
};

export async function statusHistory(orderId: string): Promise<HistoryEntry[]> {
  return [
    ...(await db.execute<HistoryEntry>(sql`
      SELECT from_status    AS "fromStatus",
             to_status      AS "toStatus",
             reason,
             actor_user_id  AS "actorUserId"
        FROM order_status_history
       WHERE order_id = ${orderId}
       ORDER BY created_at, id`)),
  ];
}

/**
 * Borrar el producto no se lleva la fila de `orders`. Las devoluciones van
 * primero: `returns.order_id` es RESTRICT (§5.7).
 */
export async function cleanOrders(): Promise<void> {
  for (const id of created.splice(0)) {
    await db.execute(sql`DELETE FROM returns WHERE order_id = ${id}`);
    await db.execute(sql`DELETE FROM orders WHERE id = ${id}`);
  }
}
