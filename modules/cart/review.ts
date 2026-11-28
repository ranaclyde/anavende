import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { compare, type Money } from "@/lib/money";
import { MAX_PER_ITEM } from "@/modules/cart/schemas";

/**
 * La revisión del carrito al abrirlo (RF-08, RN-09): actualiza precios y baja
 * cantidades al stock que queda, y devuelve los avisos. Lo sin stock o
 * desactivado no se toca.
 *
 * Escribe mientras se arma la página, a propósito: es idempotente, así que una
 * recarga solo deja de mostrar avisos ya vistos. Bloquea la fila del carrito
 * para que un «+» en el medio no pise la cantidad recién ajustada.
 */

export type CartNotice =
  | {
      kind: "precio";
      variantId: string;
      name: string;
      before: Money;
      now: Money;
    }
  | { kind: "stock"; variantId: string; name: string; remaining: number };

type Row = {
  variantId: string;
  name: string;
  colorName: string | null;
  seen: Money;
  current: Money;
  quantity: number;
  available: number;
};

export async function reviewCart(userId: string): Promise<CartNotice[]> {
  return db.transaction(async (tx) => {
    const [cart] = await tx.execute<{ id: string }>(sql`
      SELECT id FROM carts WHERE user_id = ${userId} FOR UPDATE`);
    if (!cart) return [];

    // Lo desactivado no se revisa. El `greatest(…, 0)`: un disponible negativo
    // (RF-24) es, para quien compra, lo mismo que cero.
    const rows = [
      ...(await tx.execute<Row>(sql`
        SELECT ci.variant_id      AS "variantId",
               p.name             AS name,
               co.name            AS "colorName",
               ci.last_seen_price AS seen,
               p.final_price      AS current,
               ci.quantity        AS quantity,
               greatest(v.stock_total - v.reserved_stock, 0)::int AS available
          FROM cart_items ci
          JOIN product_variants v ON v.id = ci.variant_id
          JOIN products p         ON p.id = v.product_id
          LEFT JOIN variant_colors co ON co.variant_id = v.id
         WHERE ci.cart_id = ${cart.id}
           AND v.is_active AND p.is_active
         ORDER BY ci.added_at, ci.id`)),
    ];

    const notices: CartNotice[] = [];

    for (const f of rows) {
      const priceChanged = compare(f.seen, f.current) !== 0;
      const max = Math.min(f.available, MAX_PER_ITEM);
      const needsAdjustment = f.available > 0 && f.quantity > max;

      if (!priceChanged && !needsAdjustment) continue;

      await tx.execute(sql`
        UPDATE cart_items
           SET last_seen_price = ${f.current},
               quantity        = ${needsAdjustment ? max : f.quantity}
         WHERE cart_id = ${cart.id} AND variant_id = ${f.variantId}`);

      const name = f.colorName
        ? `${f.name} (${f.colorName.toLowerCase()})`
        : f.name;

      if (priceChanged) {
        notices.push({
          kind: "precio",
          variantId: f.variantId,
          name,
          before: f.seen,
          now: f.current,
        });
      }
      if (needsAdjustment) {
        notices.push({
          kind: "stock",
          variantId: f.variantId,
          name,
          remaining: max,
        });
      }
    }

    return notices;
  });
}
