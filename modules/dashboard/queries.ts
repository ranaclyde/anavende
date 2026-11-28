import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { TIME_ZONE } from "@/lib/dates";
import type { Money } from "@/lib/money";
import { contarBajasPendientes } from "@/modules/users/baja/operaciones";

// Cada número tiene que coincidir con el listado filtrado al que enlaza
// (RF-14): el mes se recorta acá y el listado recibe la misma fecha.

/**
 * No `date_trunc('month', now())` a secas: el contenedor corre en UTC, y las
 * ventas de las tres primeras horas del mes caerían en el anterior.
 */
const MONTH_START = sql`
  (date_trunc('month', now() AT TIME ZONE ${TIME_ZONE}))::timestamp
    AT TIME ZONE ${TIME_ZONE}`;

export type TodoCounts = {
  activeOrders: number;
  /** En el umbral de RF-20 o por debajo, el cero incluido. */
  toRestock: number;
  /** De esos, cuántos ya están en cero. */
  outOfStock: number;
  closureRequests: number;
};

export async function readTodoCounts(
  lowStockThreshold: number,
): Promise<TodoCounts> {
  const [orders, stock, closures] = await Promise.all([
    db.execute<{ n: number }>(sql`
      SELECT count(*)::int AS n FROM orders WHERE status = 'activa'`),
    countStockToRestock(lowStockThreshold),
    contarBajasPendientes(),
  ]);

  return {
    activeOrders: orders[0].n,
    toRestock: stock.toRestock,
    outOfStock: stock.outOfStock,
    closureRequests: closures,
  };
}

/**
 * Se agrupa por producto antes de contar: por variante, un color agotado haría
 * «sin stock» a un producto que tiene otro con diez. La expresión es la misma
 * que la del listado de productos, para que los números coincidan.
 */
async function countStockToRestock(
  threshold: number,
): Promise<{ toRestock: number; outOfStock: number }> {
  const [row] = await db.execute<{
    toRestock: number;
    outOfStock: number;
  }>(sql`
    SELECT count(*)::int                                  AS "toRestock",
           count(*) FILTER (WHERE disponible <= 0)::int    AS "outOfStock"
      FROM (
        SELECT COALESCE(sum(v.stock_total - v.reserved_stock), 0) AS disponible
          FROM products p
          LEFT JOIN product_variants v ON v.product_id = p.id
         WHERE p.is_active
         GROUP BY p.id
      ) AS por_producto
     WHERE disponible <= ${threshold}`);

  return row;
}

export type MonthSummary = {
  /** Neto de devoluciones (RF-28). */
  sold: Money;
  orders: number;
  activeProducts: number;
  /** `AAAA-MM-DD` del 1°, para que el enlace abra el mismo recorte. */
  from: string;
};

/**
 * La misma definición de vendido que Reportes (TECHNICAL-SPEC §15). Supone que
 * `orders.total` es igual a la suma de sus renglones: si no, la resta mezcla
 * dos cosas (pasa en la base de desarrollo, con escenarios de `total` en cero).
 * Puede dar negativo de verdad: un mes flojo con una devolución grande.
 */
export async function readMonthSummary(): Promise<MonthSummary> {
  const [row] = await db.execute<MonthSummary>(sql`
    WITH mes AS (SELECT ${MONTH_START} AS inicio)
    SELECT (
             COALESCE((SELECT sum(o.total)
                         FROM orders o CROSS JOIN mes
                        WHERE o.status = 'finalizada'
                          AND o.finalized_at >= mes.inicio), 0)
           - COALESCE((SELECT sum(ri.quantity * oi.unit_price)
                         FROM returns r
                         JOIN return_items ri ON ri.return_id = r.id
                         JOIN order_items  oi ON oi.id = ri.order_item_id
                         CROSS JOIN mes
                        WHERE r.status = 'registrada'
                          AND r.created_at >= mes.inicio), 0)
           )::text AS sold,
           (SELECT count(*)::int
              FROM orders o CROSS JOIN mes
             WHERE o.status = 'finalizada'
               AND o.finalized_at >= mes.inicio) AS orders,
           (SELECT count(*)::int FROM products WHERE is_active)
             AS "activeProducts",
           to_char((SELECT inicio FROM mes) AT TIME ZONE ${TIME_ZONE},
                   'YYYY-MM-DD') AS "from"
      FROM mes`);

  return row;
}
