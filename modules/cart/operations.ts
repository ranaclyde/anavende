import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { domainError } from "@/lib/errors";
import { MAX_PER_ITEM } from "@/modules/cart/schemas";

/**
 * Todas reciben el `userId` de la sesión y ninguna el id del carrito: sin RLS,
 * es la única barrera entre carritos (§13.8).
 *
 * El carrito no reserva stock (RF-08); controlar lo disponible al agregar es
 * cortesía, la garantía es la reconfirmación de §8.4.
 *
 * Agregar y cambiar la cantidad bloquean la fila del carrito: leen antes de
 * escribir, y dos pestañas a la vez perderían una unidad.
 */

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type CartLine = { variantId: string; cantidad: number };

/**
 * `DO UPDATE` y no `DO NOTHING`: el `UPDATE` toma el bloqueo de fila si el
 * carrito ya existe, y hace que el `RETURNING` devuelva algo.
 */
async function createOrLock(tx: Tx, userId: string): Promise<string> {
  const [cart] = await tx.execute<{ id: string }>(sql`
    INSERT INTO carts (user_id) VALUES (${userId})
    ON CONFLICT (user_id) DO UPDATE SET updated_at = now()
    RETURNING id`);
  return cart.id;
}

async function lock(tx: Tx, userId: string): Promise<string | null> {
  const [cart] = await tx.execute<{ id: string }>(sql`
    SELECT id FROM carts WHERE user_id = ${userId} FOR UPDATE`);
  return cart?.id ?? null;
}

async function currentQuantity(
  tx: Tx,
  cartId: string,
  variantId: string,
): Promise<number> {
  const [row] = await tx.execute<{ quantity: number }>(sql`
    SELECT quantity FROM cart_items
     WHERE cart_id = ${cartId} AND variant_id = ${variantId}`);
  return row?.quantity ?? 0;
}

/** El `greatest(…, 0)`: un disponible negativo (RF-24) es, para quien compra, cero. */
async function availableFor(tx: Tx, variantId: string): Promise<number> {
  const [v] = await tx.execute<{ isSellable: boolean; available: number }>(sql`
    SELECT v.is_active AND p.is_active AS "isSellable",
           greatest(v.stock_total - v.reserved_stock, 0)::int AS available
      FROM product_variants v
      JOIN products p ON p.id = v.product_id
     WHERE v.id = ${variantId}`);

  if (!v) throw domainError("NOT_FOUND");

  // El mensaje por omisión dice «lo sacamos de tu carrito»; acá todavía no entró.
  if (!v.isSellable) {
    throw domainError("PRODUCT_UNAVAILABLE", {
      message: "Ese producto ya no está disponible.",
    });
  }

  return v.available;
}

function notEnoughStock(available: number, inCart: number) {
  const max = Math.min(available, MAX_PER_ITEM);

  const howMany =
    max < available
      ? `Podés llevar hasta ${max} unidades de un mismo producto`
      : max === 1
        ? "Queda 1 sola unidad"
        : `Quedan ${max} unidades`;

  const message =
    max === 0
      ? // Sin «este color»: hay productos que no se venden por color.
        "Se quedó sin stock."
      : inCart > 0
        ? `${howMany} y ya tenés ${inCart} en el carrito.`
        : `${howMany}.`;

  return domainError("INSUFFICIENT_STOCK", {
    message,
    remaining: max,
    inCart,
  });
}

/** Si la variante ya estaba, suma en el mismo renglón (UNIQUE de §5.5). */
export async function add(
  userId: string,
  { variantId, cantidad: quantity }: CartLine,
): Promise<{ quantity: number }> {
  return db.transaction(async (tx) => {
    const cartId = await createOrLock(tx, userId);
    const available = await availableFor(tx, variantId);
    const inCart = await currentQuantity(tx, cartId, variantId);

    const newQuantity = inCart + quantity;
    if (newQuantity > Math.min(available, MAX_PER_ITEM)) {
      throw notEnoughStock(available, inCart);
    }

    // El precio a la vista pasa a ser el «visto», también si el renglón ya existía.
    await tx.execute(sql`
      INSERT INTO cart_items (cart_id, variant_id, quantity, last_seen_price)
      SELECT ${cartId}, v.id, ${newQuantity}, p.final_price
        FROM product_variants v
        JOIN products p ON p.id = v.product_id
       WHERE v.id = ${variantId}
      ON CONFLICT (cart_id, variant_id) DO UPDATE
        SET quantity        = excluded.quantity,
            last_seen_price = excluded.last_seen_price`);

    return { quantity: newQuantity };
  });
}

/**
 * Bajar se puede siempre, aunque el stock ya no alcance: si no, quien tiene 4
 * y quedan 1 no podría acercarse. Solo se controla lo disponible al subir.
 */
export async function changeQuantity(
  userId: string,
  { variantId, cantidad: quantity }: CartLine,
): Promise<{ quantity: number }> {
  return db.transaction(async (tx) => {
    const cartId = await lock(tx, userId);
    const current = cartId ? await currentQuantity(tx, cartId, variantId) : 0;

    if (!cartId || current === 0) {
      throw domainError("NOT_FOUND", {
        message: "Ese producto ya no está en tu carrito.",
      });
    }

    if (quantity > current) {
      const available = await availableFor(tx, variantId);
      if (quantity > Math.min(available, MAX_PER_ITEM)) {
        throw notEnoughStock(available, 0);
      }
    }

    await tx.execute(sql`
      UPDATE cart_items SET quantity = ${quantity}
       WHERE cart_id = ${cartId} AND variant_id = ${variantId}`);

    return { quantity };
  });
}

/** Quitar algo que ya no está no es un error (doble clic, dos pestañas). */
export async function remove(
  userId: string,
  variantId: string,
): Promise<{ removed: boolean }> {
  const rows = [
    ...(await db.execute<{ id: string }>(sql`
      DELETE FROM cart_items ci
       USING carts c
       WHERE ci.cart_id = c.id
         AND c.user_id = ${userId}
         AND ci.variant_id = ${variantId}
      RETURNING ci.id`)),
  ];
  return { removed: rows.length > 0 };
}

/** Se van los renglones y el carrito queda: es uno por usuario (§5.5). */
export async function clear(userId: string): Promise<{ removedCount: number }> {
  const rows = [
    ...(await db.execute<{ id: string }>(sql`
      DELETE FROM cart_items ci
       USING carts c
       WHERE ci.cart_id = c.id
         AND c.user_id = ${userId}
      RETURNING ci.id`)),
  ];
  return { removedCount: rows.length };
}
