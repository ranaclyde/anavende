import "server-only";

import { sql, type SQL } from "drizzle-orm";

import { db } from "@/db";
import type { UserStatusEvent } from "@/db/schema";
import type { Money } from "@/lib/money";
import type { OrderStatus } from "@/modules/orders/statuses";
import { faceFor } from "@/modules/users/avatar";
import {
  PAGE_SIZE,
  type StatusFilter,
  type UserFilters,
} from "@/modules/users/admin/filters";

/**
 * Solo para el panel: no filtran por dueño, y la guardia es el layout de
 * `/admin` más el `.auth("admin")` de cada acción (§13.8).
 */

export type UserRole = "admin" | "customer";

export type ListedUser = {
  id: string;
  name: string;
  email: string;
  /** `null` en la cuenta de Google que todavía no lo cargó (§13.4). */
  phone: string | null;
  face: string;
  hasPhoto: boolean;
  role: UserRole;
  banned: boolean;
  closureRequested: boolean;
  closed: boolean;
  createdAt: string;
  orders: number;
};

type WithAvatarKey<T> = Omit<T, "face" | "hasPhoto"> & {
  avatarKey: string | null;
};

function withFace<T extends { id: string }>({
  avatarKey,
  ...row
}: T & { avatarKey: string | null }) {
  return {
    ...row,
    face: faceFor({ id: row.id, avatarKey }),
    hasPhoto: avatarKey !== null,
  };
}

/** Los comodines de `ILIKE` se escapan: sin esto, buscar «50%» trae todo. */
function escapeWildcards(term: string): string {
  return term.replace(/[\\%_]/g, "\\$&");
}

function searchCondition(q: string): SQL {
  const term = sql`immutable_unaccent(lower(${escapeWildcards(q)}))`;
  return sql`(
       immutable_unaccent(lower(p.full_name)) ILIKE '%' || ${term} || '%'
    OR immutable_unaccent(lower(p.email))     ILIKE '%' || ${term} || '%'
  )`;
}

function conditions(filters: UserFilters): SQL {
  const parts: SQL[] = [];

  if (filters.q) parts.push(searchCondition(filters.q));
  if (filters.role !== "todos") parts.push(sql`p.role = ${filters.role}`);
  // La baja pedida no saca de «activos»: la cuenta entra, en solo lectura.
  if (filters.status === "bloqueados") parts.push(sql`p.is_banned`);
  if (filters.status === "dados-de-baja")
    parts.push(sql`p.closed_at IS NOT NULL`);
  if (filters.status === "baja-pedida")
    parts.push(sql`p.closure_requested_at IS NOT NULL AND p.closed_at IS NULL`);
  if (filters.status === "activos")
    parts.push(sql`NOT p.is_banned AND p.closed_at IS NULL`);

  return parts.length
    ? sql`WHERE ${sql.join(parts, sql` AND `)}`
    : sql`WHERE true`;
}

export async function listUsers(
  filters: UserFilters,
): Promise<{ users: ListedUser[]; total: number }> {
  const where = conditions(filters);

  const [rows, [countRow]] = await Promise.all([
    db.execute<WithAvatarKey<ListedUser>>(sql`
      SELECT p.id,
             p.full_name  AS name,
             p.email,
             p.phone      AS phone,
             p.avatar_key AS "avatarKey",
             p.role       AS role,
             p.is_banned  AS banned,
             (p.closure_requested_at IS NOT NULL
              AND p.closed_at IS NULL)        AS "closureRequested",
             p.closed_at IS NOT NULL          AS closed,
             p.created_at AS "createdAt",
             (SELECT count(*)::int FROM orders o WHERE o.user_id = p.id)
               AS orders
        FROM user_profiles p
        ${where}
       ORDER BY p.role, p.full_name
       LIMIT ${PAGE_SIZE} OFFSET ${(filters.page - 1) * PAGE_SIZE}`),
    db.execute<{ total: number }>(sql`
      SELECT count(*)::int AS total FROM user_profiles p ${where}`),
  ]);

  return { users: rows.map(withFace), total: countRow.total };
}

/**
 * No recibe los filtros a propósito: la solapa cuenta el total (§6.9). Los
 * cinco números se pisan y no suman el total. Las condiciones tienen que ser
 * las mismas de `condiciones()`, o la solapa y el listado no coincidirían.
 */
export async function countByStatus(): Promise<Record<StatusFilter, number>> {
  const [row] = await db.execute<Record<StatusFilter, number>>(sql`
    SELECT count(*)::int AS "todos",
           count(*) FILTER (
             WHERE NOT is_banned AND closed_at IS NULL)::int AS "activos",
           count(*) FILTER (WHERE is_banned)::int AS "bloqueados",
           count(*) FILTER (
             WHERE closure_requested_at IS NOT NULL
               AND closed_at IS NULL)::int          AS "baja-pedida",
           count(*) FILTER (
             WHERE closed_at IS NOT NULL)::int      AS "dados-de-baja"
      FROM user_profiles`);

  return row;
}

export type UserOrder = {
  orderNumber: number;
  status: OrderStatus;
  createdAt: string;
  total: Money;
  units: number;
};

export type StatusChange = {
  event: UserStatusEvent;
  reason: string | null;
  author: string | null;
  date: string;
};

export type AdminUser = ListedUser & {
  firstName: string;
  lastName: string;
  banReason: string | null;
  bannedAt: string | null;
  bannedBy: string | null;
  /** Sigue después de ejecutar la baja, a propósito; revertirla lo borra. */
  closureReason: string | null;
  closureRequestedAt: string | null;
  closedAt: string | null;
  closedBy: string | null;
  recentOrders: UserOrder[];
  statusHistory: StatusChange[];
};

export async function readAdminUser(id: string): Promise<AdminUser | null> {
  const [row] = await db.execute<WithAvatarKey<AdminUser>>(sql`
    SELECT p.id,
           p.full_name  AS name,
           p.first_name AS "firstName",
           p.last_name  AS "lastName",
           p.email,
           p.phone      AS phone,
           p.avatar_key AS "avatarKey",
           p.role       AS role,
           p.is_banned  AS banned,
           p.ban_reason AS "banReason",
           p.banned_at  AS "bannedAt",
           b.full_name  AS "bannedBy",
           (p.closure_requested_at IS NOT NULL
            AND p.closed_at IS NULL)        AS "closureRequested",
           p.closed_at IS NOT NULL          AS closed,
           p.closure_reason       AS "closureReason",
           p.closure_requested_at AS "closureRequestedAt",
           p.closed_at            AS "closedAt",
           c.full_name            AS "closedBy",
           p.created_at AS "createdAt",
           (SELECT count(*)::int FROM orders o WHERE o.user_id = p.id)
             AS orders,
           (SELECT coalesce(
                     json_agg(
                       json_build_object(
                         'orderNumber',   u.order_number,
                         'status',   u.status,
                         'createdAt', u.created_at,
                         'total',    u.total::text,
                         'units', (SELECT coalesce(sum(i.quantity), 0)::int
                                        FROM order_items i
                                       WHERE i.order_id = u.id)
                       )
                       ORDER BY u.created_at DESC, u.order_number DESC
                     ),
                     '[]'::json)
              FROM (SELECT o.* FROM orders o
                     WHERE o.user_id = p.id
                     ORDER BY o.created_at DESC, o.order_number DESC
                     LIMIT 5) u) AS "recentOrders",
           (SELECT coalesce(
                     json_agg(
                       json_build_object(
                         'event', h.event,
                         'reason', h.reason,
                         'author',  a.full_name,
                         'date',  h.created_at
                       )
                       ORDER BY h.created_at DESC
                     ),
                     '[]'::json)
              FROM user_status_history h
              LEFT JOIN user_profiles a ON a.id = h.actor_user_id
             WHERE h.user_id = p.id) AS "statusHistory"
      FROM user_profiles p
      LEFT JOIN user_profiles b ON b.id = p.banned_by
      LEFT JOIN user_profiles c ON c.id = p.closed_by
     WHERE p.id = ${id}`);

  return row ? withFace(row) : null;
}

export async function countAdmins(): Promise<number> {
  const [row] = await db.execute<{ n: number }>(sql`
    SELECT count(*)::int AS n FROM user_profiles WHERE role = 'admin'`);
  return row.n;
}
