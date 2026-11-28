import "server-only";

import { sql, type SQL } from "drizzle-orm";

import { db } from "@/db";
import { TIME_ZONE } from "@/lib/dates";
import type { Money } from "@/lib/money";
import { PAGE_SIZE, type ReturnFilters } from "@/modules/returns/filters";

// Los montos salen como `::text`: `json_build_object` convertiría el `numeric`
// a número de JavaScript y se perderían centavos.

export type ReturnStatus = "registrada" | "anulada";

export type ReturnedItem = {
  orderItemId: string;
  name: string;
  color: string | null;
  quantity: number;
  restocks: boolean;
  reason: string | null;
};

export type OrderReturn = {
  id: string;
  status: ReturnStatus;
  reason: string;
  voidReason: string | null;
  /** El nombre del perfil, o `null` si ya no está (`created_by` es `SET NULL`). */
  author: string | null;
  createdAt: string;
  voidedAt: string | null;
  units: number;
  /** Al precio de esa orden (RN-12), no al de hoy. */
  amount: Money;
  items: ReturnedItem[];
};

export type ListedReturn = OrderReturn & {
  orderNumber: number;
  customerName: string;
};

const ITEMS = sql`
  (SELECT coalesce(
            json_agg(
              json_build_object(
                'orderItemId', oi.id,
                'name',        oi.product_name,
                'color',       oi.color_name,
                'quantity',    ri.quantity,
                'restocks',    ri.restocks,
                'reason',      ri.reason
              )
              ORDER BY oi.product_name, oi.color_name
            ),
            '[]'::json)
     FROM return_items ri
     JOIN order_items oi ON oi.id = ri.order_item_id
    WHERE ri.return_id = r.id) AS items`;

const UNITS = sql`
  (SELECT coalesce(sum(ri.quantity), 0)::int
     FROM return_items ri
    WHERE ri.return_id = r.id) AS units`;

const AMOUNT = sql`
  (SELECT coalesce(sum(ri.quantity * oi.unit_price), 0)::text
     FROM return_items ri
     JOIN order_items oi ON oi.id = ri.order_item_id
    WHERE ri.return_id = r.id) AS amount`;

const FIELDS = sql`
  r.id,
  r.status      AS status,
  r.reason      AS reason,
  r.void_reason AS "voidReason",
  r.created_at  AS "createdAt",
  r.voided_at   AS "voidedAt",
  a.full_name   AS author,
  ${UNITS},
  ${AMOUNT},
  ${ITEMS}`;

/**
 * Por número de orden y no por `id`, para que el detalle la pida en paralelo
 * con la orden y no en cascada.
 */
export async function orderReturns(
  orderNumber: number,
): Promise<OrderReturn[]> {
  const rows = await db.execute<OrderReturn>(sql`
    SELECT ${FIELDS}
      FROM returns r
      JOIN orders o ON o.id = r.order_id
      LEFT JOIN user_profiles a ON a.id = r.created_by
     WHERE o.order_number = ${orderNumber}
     ORDER BY r.created_at DESC, r.id DESC`);

  return [...rows];
}

/**
 * Solo cuenta las registradas, el mismo criterio del tope de `record.ts`:
 * si contaran distinto, la pantalla ofrecería lo que el dominio rechaza.
 */
export function returnedByItem(
  returns: readonly OrderReturn[],
): Map<string, number> {
  const counts = new Map<string, number>();

  for (const returnRow of returns) {
    if (returnRow.status !== "registrada") continue;
    for (const item of returnRow.items) {
      counts.set(
        item.orderItemId,
        (counts.get(item.orderItemId) ?? 0) + item.quantity,
      );
    }
  }

  return counts;
}

/**
 * Compartido por las filas y el conteo. El rango va `AT TIME ZONE` a la zona
 * del negocio e incluye el día de `to` entero: el servidor corre en UTC.
 */
function conditions(filters: ReturnFilters): SQL {
  const parts: SQL[] = [];

  if (filters.status !== "todas") {
    parts.push(
      sql`r.status = ${filters.status === "registradas" ? "registrada" : "anulada"}`,
    );
  }

  if (filters.restock !== "todas") {
    const restocksAny = sql`EXISTS (SELECT 1 FROM return_items ri
                                    WHERE ri.return_id = r.id AND ri.restocks)`;
    parts.push(
      filters.restock === "con" ? restocksAny : sql`NOT ${restocksAny}`,
    );
  }

  if (filters.from) {
    parts.push(sql`r.created_at >=
      (${filters.from}::date)::timestamp AT TIME ZONE ${TIME_ZONE}`);
  }
  if (filters.to) {
    parts.push(sql`r.created_at <
      (${filters.to}::date + 1)::timestamp AT TIME ZONE ${TIME_ZONE}`);
  }

  return parts.length
    ? sql`WHERE ${sql.join(parts, sql` AND `)}`
    : sql`WHERE true`;
}

export async function listReturns(
  filters: ReturnFilters,
): Promise<{ returns: ListedReturn[]; total: number }> {
  const where = conditions(filters);

  const [rows, [countRow]] = await Promise.all([
    db.execute<ListedReturn>(sql`
      SELECT ${FIELDS},
             o.order_number  AS "orderNumber",
             o.customer_name AS "customerName"
        FROM returns r
        JOIN orders o ON o.id = r.order_id
        LEFT JOIN user_profiles a ON a.id = r.created_by
        ${where}
       ORDER BY r.created_at DESC, r.id DESC
       LIMIT ${PAGE_SIZE} OFFSET ${(filters.page - 1) * PAGE_SIZE}`),
    db.execute<{ total: number }>(sql`
      SELECT count(*)::int AS total FROM returns r ${where}`),
  ]);

  return { returns: [...rows], total: countRow.total };
}

/** Del total, no del filtro puesto: una solapa es un indicador. */
export async function countReturnsByStatus(): Promise<{
  recorded: number;
  voided: number;
}> {
  const [row] = await db.execute<{ recorded: number; voided: number }>(
    sql`
    SELECT count(*) FILTER (WHERE status = 'registrada')::int AS recorded,
           count(*) FILTER (WHERE status = 'anulada')::int    AS voided
      FROM returns`,
  );
  return row;
}
