import "server-only";

import { sql, type SQL } from "drizzle-orm";

import { db } from "@/db";
import type { ShippingAddressSnapshot } from "@/db/schema/orders";
import { TIME_ZONE } from "@/lib/dates";
import type { Money } from "@/lib/money";
import type { OrderStatus } from "@/modules/orders/statuses";
import {
  tabStatus,
  PAGE_SIZE,
  type OrderFilters,
  type Tab,
} from "@/modules/orders/filters-admin";
import type { OrderItem } from "@/modules/orders/queries";

/**
 * Lecturas del panel: no filtran por `user_id`, al revés de `queries.ts`. La
 * guardia es el rol admin; no mezclarlas en un archivo (§13.8).
 */

export type OrderOrigin = "web" | "manual";

export type ListedOrder = {
  orderNumber: number;
  status: OrderStatus;
  origin: OrderOrigin;
  /** ISO, como la devuelve el driver con SQL crudo. */
  createdAt: string;
  customerName: string;
  customerEmail: string | null;
  total: Money;
  /** Unidades, no renglones. */
  units: number;
  /** Con dirección es un envío; sin ella, un retiro (`delivery.ts`). */
  shippingAddress: object | null;
};

/** Sin esto, buscar «50%» con `ILIKE` traería todo. */
function escapeWildcards(term: string): string {
  return term.replace(/[\\%_]/g, "\\$&");
}

/** El número se compara exacto («104» no trae la #1043); nombre y email, por subcadena. */
function searchCondition(q: string): SQL {
  const term = sql`immutable_unaccent(lower(${escapeWildcards(q)}))`;
  const digits = q.replace(/^#/, "");
  const byNumber = /^\d{1,9}$/.test(digits)
    ? sql`o.order_number = ${Number.parseInt(digits, 10)} OR `
    : sql``;

  return sql`(
    ${byNumber}
       immutable_unaccent(lower(o.customer_name))              ILIKE '%' || ${term} || '%'
    OR immutable_unaccent(lower(coalesce(o.customer_email, ''))) ILIKE '%' || ${term} || '%'
  )`;
}

/**
 * Finalizadas y canceladas filtran por la fecha de su estado: el tablero
 * cuenta ventas por `finalized_at` y enlaza acá, y los dos números tienen que coincidir.
 */
function rangeColumn(tab: Tab): SQL {
  if (tab === "finalizadas") return sql`o.finalized_at`;
  if (tab === "canceladas") return sql`o.cancelled_at`;
  return sql`o.created_at`;
}

/**
 * Compartido por el listado y el conteo. `to` se compara con el día
 * siguiente para incluirlo entero, y los cortes van en la zona del negocio:
 * el servidor corre en UTC y el filtro no coincidiría con la fecha que se muestra.
 */
function conditions(filters: OrderFilters): SQL {
  const parts: SQL[] = [];
  const dateColumn = rangeColumn(filters.tab);

  const status = tabStatus(filters.tab);
  if (status) parts.push(sql`o.status = ${status}`);
  if (filters.origin !== "todos") {
    parts.push(sql`o.origin = ${filters.origin}`);
  }
  if (filters.q) parts.push(searchCondition(filters.q));
  if (filters.from) {
    parts.push(sql`${dateColumn} >=
      (${filters.from}::date)::timestamp AT TIME ZONE ${TIME_ZONE}`);
  }
  if (filters.to) {
    parts.push(sql`${dateColumn} <
      (${filters.to}::date + 1)::timestamp AT TIME ZONE ${TIME_ZONE}`);
  }

  return parts.length
    ? sql`WHERE ${sql.join(parts, sql` AND `)}`
    : sql`WHERE true`;
}

/** Una página del listado, de la más nueva a la más vieja, y el total. */
export async function listAdminOrders(
  filters: OrderFilters,
): Promise<{ orders: ListedOrder[]; total: number }> {
  const where = conditions(filters);

  const [rows, [countRow]] = await Promise.all([
    db.execute<ListedOrder>(sql`
      SELECT o.order_number     AS "orderNumber",
             o.status           AS status,
             o.origin           AS origin,
             o.created_at       AS "createdAt",
             o.customer_name    AS "customerName",
             o.customer_email   AS "customerEmail",
             o.total,
             o.shipping_address AS "shippingAddress",
             (SELECT coalesce(sum(i.quantity), 0)::int
                FROM order_items i WHERE i.order_id = o.id) AS units
        FROM orders o
        ${where}
       ORDER BY o.created_at DESC, o.order_number DESC
       LIMIT ${PAGE_SIZE} OFFSET ${(filters.page - 1) * PAGE_SIZE}`),
    db.execute<{ total: number }>(sql`
      SELECT count(*)::int AS total FROM orders o ${where}`),
  ]);

  return { orders: [...rows], total: countRow.total };
}

export async function countByStatus(): Promise<Record<OrderStatus, number>> {
  const rows = await db.execute<{ status: OrderStatus; n: number }>(sql`
    SELECT status AS status, count(*)::int AS n FROM orders GROUP BY status`);

  const countRow: Record<OrderStatus, number> = {
    activa: 0,
    finalizada: 0,
    cancelada: 0,
  };
  for (const row of rows) countRow[row.status] = row.n;
  return countRow;
}

/**
 * `isCustomer` compara con el dueño de la orden, no con el rol: el rol es
 * el de hoy y puede haber cambiado desde la transición.
 */
export type HistoryEntry = {
  from: OrderStatus | null;
  to: OrderStatus;
  reason: string | null;
  /** El nombre del perfil, o `null` si la hizo el sistema o el perfil ya no está. */
  author: string | null;
  isCustomer: boolean;
  at: string;
};

/**
 * El snapshot del renglón más los contadores de hoy. Cancelar y editar miran
 * `disponible`; finalizar mira `stock`, porque baja total y reserva a la vez y
 * el disponible no cambia. `null` si la variante ya no existe.
 */
export type AdminOrderItem = OrderItem & {
  available: number | null;
  stock: number | null;
};

export type AdminOrder = {
  orderNumber: number;
  status: OrderStatus;
  origin: OrderOrigin;
  createdAt: string;
  finalizedAt: string | null;
  cancelledAt: string | null;
  customerName: string;
  customerEmail: string | null;
  customerPhone: string;
  shippingAddress: ShippingAddressSnapshot | null;
  notes: string | null;
  total: Money;
  units: number;
  items: AdminOrderItem[];
  /** La cuenta, que puede no coincidir con el snapshot de arriba (compra para un tercero). */
  account: { id: string; name: string; email: string } | null;
  history: HistoryEntry[];
};

/**
 * Los montos van a `::text` porque `json_build_object` convierte `numeric` a
 * número de JavaScript y se pierden centavos.
 */
export async function readAdminOrder(
  orderNumber: number,
): Promise<AdminOrder | null> {
  const [row] = await db.execute<Omit<AdminOrder, "unidades">>(sql`
    SELECT o.order_number     AS "orderNumber",
           o.status           AS status,
           o.origin           AS origin,
           o.created_at       AS "createdAt",
           o.finalized_at     AS "finalizedAt",
           o.cancelled_at     AS "cancelledAt",
           o.customer_name    AS "customerName",
           o.customer_email   AS "customerEmail",
           o.customer_phone   AS "customerPhone",
           o.shipping_address AS "shippingAddress",
           o.notes            AS notes,
           o.total,
           CASE WHEN p.id IS NULL THEN NULL ELSE
             json_build_object('id', p.id, 'name', p.full_name,
                               'email', p.email)
           END AS account,
           (SELECT coalesce(
                     json_agg(
                       json_build_object(
                         'id',             i.id,
                         'name',         i.product_name,
                         'brand',          i.brand_name,
                         'color',          i.color_name,
                         'quantity',       i.quantity,
                         'unitPrice', i.unit_price::text,
                         'subtotal',       i.subtotal::text,
                         'available',     CASE WHEN v.id IS NULL THEN NULL
                                                ELSE v.stock_total
                                                     - v.reserved_stock END,
                         'stock',          v.stock_total
                       )
                       ORDER BY i.product_name, i.color_name
                     ),
                     '[]'::json)
              FROM order_items i
              LEFT JOIN product_variants v ON v.id = i.variant_id
             WHERE i.order_id = o.id) AS items,
           (SELECT coalesce(
                     json_agg(
                       json_build_object(
                         'from',         h.from_status,
                         'to',         h.to_status,
                         'reason',        h.reason,
                         'author',         a.full_name,
                         'isCustomer', h.actor_user_id IS NOT NULL
                                          AND h.actor_user_id = o.user_id,
                         'at',        h.created_at
                       )
                       ORDER BY h.created_at, h.id
                     ),
                     '[]'::json)
              FROM order_status_history h
              LEFT JOIN user_profiles a ON a.id = h.actor_user_id
             WHERE h.order_id = o.id) AS history
      FROM orders o
      LEFT JOIN user_profiles p ON p.id = o.user_id
     WHERE o.order_number = ${orderNumber}`);

  if (!row) return null;

  const units = row.items.reduce((sum, item) => sum + item.quantity, 0);
  return { ...row, units };
}

/** Sin filtrar por dueño, al revés de `myOrderId`: solo para acciones `.auth("admin")`. */
export async function orderIdByNumber(
  orderNumber: number,
): Promise<string | null> {
  const [row] = await db.execute<{ id: string }>(sql`
    SELECT id FROM orders WHERE order_number = ${orderNumber}`);
  return row?.id ?? null;
}
