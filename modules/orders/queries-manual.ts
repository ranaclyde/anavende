import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { ShippingAddressSnapshot } from "@/db/schema/orders";
import type { Money } from "@/lib/money";

/** Sin esto, buscar «50%» traería todo y «USB_C» encontraría cualquier cosa. */
function escapeWildcards(term: string): string {
  return term.replace(/[\\%_]/g, "\\$&");
}

const MAX_RESULTS = 12;

export type VariantForOrder = {
  variantId: string;
  name: string;
  brand: string;
  color: string | null;
  /** El vigente, con descuento aplicado. */
  price: Money;
  available: number;
  /** El stock real: es lo que baja si la orden nace finalizada. */
  stock: number;
  /** Dados de baja se muestran igual: la venta manual puede ser la del último que quedaba. */
  inactive: boolean;
};

/** Por nombre de producto o de marca; devuelve variantes, no productos. */
export async function findVariantsForOrder(
  q: string,
): Promise<VariantForOrder[]> {
  const term = q.trim();
  if (term.length < 2) return [];

  const pattern = sql`immutable_unaccent(lower(${escapeWildcards(term)}))`;

  return [
    ...(await db.execute<VariantForOrder>(sql`
      SELECT v.id            AS "variantId",
             p.name          AS name,
             b.name          AS brand,
             c.name          AS color,
             p.final_price   AS price,
             v.stock_total - v.reserved_stock AS available,
             v.stock_total   AS stock,
             NOT (p.is_active AND v.is_active) AS inactive
        FROM product_variants v
        JOIN products p    ON p.id = v.product_id
        JOIN brands b      ON b.id = p.brand_id
        LEFT JOIN variant_colors c ON c.variant_id = v.id
       WHERE immutable_unaccent(lower(p.name)) ILIKE '%' || ${pattern} || '%'
          OR immutable_unaccent(lower(b.name)) ILIKE '%' || ${pattern} || '%'
       -- Lo vendible primero, y después por nombre: buscando «teclado», lo
       -- que no se puede entregar no tiene por qué encabezar la lista.
       ORDER BY (p.is_active AND v.is_active) DESC, p.name, c.name
       LIMIT ${MAX_RESULTS}`)),
  ];
}

export type CustomerForOrder = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  addresses: (ShippingAddressSnapshot & { id: string; label: string })[];
};

/** Por nombre o email. Excluye bloqueados y cuentas con baja pedida. */
export async function findCustomersForOrder(
  q: string,
): Promise<CustomerForOrder[]> {
  const term = q.trim();
  if (term.length < 2) return [];

  const pattern = sql`immutable_unaccent(lower(${escapeWildcards(term)}))`;

  return [
    ...(await db.execute<CustomerForOrder>(sql`
      SELECT u.id,
             u.full_name AS name,
             u.email,
             u.phone     AS phone,
             (SELECT coalesce(
                       json_agg(
                         json_build_object(
                           'id',            a.id,
                           'label',         a.label,
                           'recipientName', a.recipient_name,
                           'phone',         a.phone,
                           'street',        a.street,
                           'number',        a.number,
                           'apartment',     a.apartment,
                           'notes',         a.notes,
                           'city',          a.city,
                           'province',      a.province,
                           'postalCode',    a.postal_code
                         )
                         ORDER BY a.is_default DESC, a.created_at
                       ),
                       '[]'::json)
                FROM addresses a
               WHERE a.user_id = u.id) AS addresses
        FROM user_profiles u
       WHERE NOT u.is_banned
         AND u.closure_requested_at IS NULL
         AND (immutable_unaccent(lower(u.full_name)) ILIKE '%' || ${pattern} || '%'
              OR immutable_unaccent(lower(u.email))  ILIKE '%' || ${pattern} || '%')
       ORDER BY u.full_name
       LIMIT ${MAX_RESULTS}`)),
  ];
}
