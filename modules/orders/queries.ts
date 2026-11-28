import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { POR_PAGINA } from "@/modules/catalog/products/filtros-tienda";
import type { ShippingAddressSnapshot } from "@/db/schema/orders";
import type { Money } from "@/lib/money";
import type { OrderStatus } from "@/modules/orders/statuses";

/**
 * Lado del comprador: todas filtran por `user_id` de la sesión, que sin RLS es
 * la única barrera (§13.8). Una orden ajena responde igual que una inexistente.
 */

/** El snapshot de `order_items` (RN-12), no el producto vivo: por eso no hay foto. */
export type OrderItem = {
  id: string;
  name: string;
  brand: string;
  color: string | null;
  quantity: number;
  unitPrice: Money;
  subtotal: Money;
};

/**
 * `byShop` compara el autor con el dueño de la orden, no el rol. Un autor
 * en blanco cuenta como la tienda: el comprador siempre queda registrado.
 */
export type OrderCancellation = {
  byShop: boolean;
  /** Sólo el que escribe la vendedora. */
  reason: string | null;
};

export type CustomerOrder = {
  orderNumber: number;
  status: OrderStatus;
  /** ISO, como la devuelve el driver con SQL crudo. */
  createdAt: string;
  total: Money;
  units: number;
  /** El del pedido, no el de la cuenta. */
  customerName: string;
  items: OrderItem[];
  shippingAddress: ShippingAddressSnapshot | null;
  /** `null` mientras no esté cancelada. */
  cancellation: OrderCancellation | null;
};

export async function readCustomerOrder(
  userId: string,
  orderNumber: number,
): Promise<CustomerOrder | null> {
  const [row] = await db.execute<Omit<CustomerOrder, "unidades">>(sql`
    SELECT o.order_number     AS "orderNumber",
           o.status           AS status,
           o.created_at       AS "createdAt",
           o.total,
           o.customer_name    AS "customerName",
           o.shipping_address AS "shippingAddress",
           (SELECT coalesce(
                     json_agg(
                       json_build_object(
                         'id',             i.id,
                         'name',         i.product_name,
                         'brand',          i.brand_name,
                         'color',          i.color_name,
                         'quantity',       i.quantity,
                         'unitPrice', i.unit_price::text,
                         'subtotal',       i.subtotal::text
                       )
                       ORDER BY i.product_name, i.color_name
                     ),
                     '[]'::json)
              FROM order_items i WHERE i.order_id = o.id) AS items,
           -- La última cancelación de esta orden, que es también la única:
           -- de cancelada no se sale (RF-13). El orden está igual, porque una
           -- consulta que depende de que haya una sola fila se rompe sola el
           -- día que eso deje de ser cierto.
           CASE WHEN o.status = 'cancelada' THEN (
             SELECT json_build_object(
                      'byShop', h.actor_user_id IS DISTINCT FROM o.user_id,
                      'reason',      h.reason)
               FROM order_status_history h
              WHERE h.order_id = o.id
                AND h.to_status = 'cancelada'
              ORDER BY h.created_at DESC, h.id DESC
              LIMIT 1
           ) END AS cancellation
      FROM orders o
     WHERE o.order_number = ${orderNumber}
       AND o.user_id = ${userId}`);

  if (!row) return null;

  const units = row.items.reduce((sum, item) => sum + item.quantity, 0);
  return { ...row, units };
}

export type PurchaseSummary = {
  orderNumber: number;
  status: OrderStatus;
  createdAt: string;
  total: Money;
  units: number;
  /** «Auricular Cloud II y 1 más». */
  summary: string;
};

export async function readMyPurchases(
  userId: string,
  { page = 1, perPage = POR_PAGINA }: { page?: number; perPage?: number } = {},
): Promise<{ purchases: PurchaseSummary[]; total: number }> {
  const [rows, [countRow]] = await Promise.all([
    db.execute<PurchaseSummary>(sql`
      SELECT o.order_number AS "orderNumber",
             o.status       AS status,
             o.created_at   AS "createdAt",
             o.total,
             (SELECT coalesce(sum(i.quantity), 0)::int
                FROM order_items i WHERE i.order_id = o.id) AS units,
             (SELECT CASE
                       WHEN count(*) <= 1 THEN min(i.product_name)
                       ELSE min(i.product_name) || ' y ' ||
                            (count(*) - 1)::text || ' más'
                     END
                FROM order_items i WHERE i.order_id = o.id) AS summary
        FROM orders o
       WHERE o.user_id = ${userId}
       ORDER BY o.created_at DESC, o.order_number DESC
       LIMIT ${perPage} OFFSET ${(page - 1) * perPage}`),
    db.execute<{ total: number }>(sql`
      SELECT count(*)::int AS total FROM orders WHERE user_id = ${userId}`),
  ]);

  return { purchases: [...rows], total: countRow.total };
}

/** `null` para la orden de otro, igual que si no existiera: el número es adivinable. */
export async function myOrderId(
  userId: string,
  orderNumber: number,
): Promise<string | null> {
  const [row] = await db.execute<{ id: string }>(sql`
    SELECT id FROM orders
     WHERE order_number = ${orderNumber} AND user_id = ${userId}`);
  return row?.id ?? null;
}
