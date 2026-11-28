import "server-only";

import { sql } from "drizzle-orm";

import { domainError, isDomainError } from "@/lib/errors";
import { cancelOrder } from "@/modules/orders/statuses";
import { release, reserve, type Transaction } from "@/modules/stock/operations";

/**
 * Edición de una orden activa (RF-22). Quitar libera y no falla; sumar reserva
 * y, si no alcanza, se niega (no advierte como la orden manual).
 *
 * La orden se bloquea con `FOR UPDATE` antes de mirarle el estado: sin eso,
 * otra transacción podría finalizarla en el medio y se liberaría una reserva
 * que la venta ya consumió.
 *
 * Las ediciones se anotan en `order_status_history` como `activa → activa`.
 */

type ItemContext = {
  orderId: string;
  orderItemId: string;
  actorUserId?: string | null;
};

type LiveItem = {
  variantId: string | null;
  quantity: number;
  productName: string;
  colorName: string | null;
};

async function requireActiveOrder(
  tx: Transaction,
  orderId: string,
): Promise<void> {
  const [order] = await tx.execute<{ status: string }>(sql`
    SELECT status FROM orders WHERE id = ${orderId} FOR UPDATE`);

  if (!order) throw domainError("NOT_FOUND");

  if (order.status !== "activa") {
    throw domainError("INVALID_ORDER_STATE", {
      currentStatus: order.status,
      message: "Solo se pueden editar órdenes activas. Actualizá la página.",
    });
  }
}

async function readItem(tx: Transaction, ctx: ItemContext): Promise<LiveItem> {
  // El `order_id` no es redundante: sin él, un ítem de otra orden se editaría
  // con el bloqueo y los chequeos de esta.
  const [item] = await tx.execute<LiveItem>(sql`
    SELECT variant_id   AS "variantId",
           quantity,
           product_name AS "productName",
           color_name   AS "colorName"
      FROM order_items
     WHERE id = ${ctx.orderItemId} AND order_id = ${ctx.orderId}`);

  if (!item) throw domainError("NOT_FOUND");
  return item;
}

async function countItems(tx: Transaction, orderId: string): Promise<number> {
  const [row] = await tx.execute<{ n: number }>(sql`
    SELECT count(*)::int AS n FROM order_items WHERE order_id = ${orderId}`);
  return row.n;
}

async function recomputeTotal(tx: Transaction, orderId: string): Promise<void> {
  await tx.execute(sql`
    UPDATE orders
       SET total = (SELECT COALESCE(SUM(subtotal), 0)
                      FROM order_items WHERE order_id = ${orderId}),
           updated_at = now()
     WHERE id = ${orderId}`);
}

async function logEdit(
  tx: Transaction,
  args: { orderId: string; reason: string; actorUserId?: string | null },
): Promise<void> {
  await tx.execute(sql`
    INSERT INTO order_status_history
      (order_id, from_status, to_status, reason, actor_user_id)
    VALUES
      (${args.orderId}, 'activa', 'activa', ${args.reason},
       ${args.actorUserId ?? null})`);
}

/** «Teclado Mecánico (Negro)». */
function describeItem(item: LiveItem): string {
  return item.colorName
    ? `${item.productName} (${item.colorName})`
    : item.productName;
}

export type RemoveResult = {
  orderCancelled: boolean;
};

export async function removeItem(
  tx: Transaction,
  args: ItemContext & {
    /** Sin `true`, quitar el último ítem se rechaza en vez de cancelar la orden. */
    allowCancel?: boolean;
    reason?: string | null;
  },
): Promise<RemoveResult> {
  await requireActiveOrder(tx, args.orderId);
  const item = await readItem(tx, args);

  const isLast = (await countItems(tx, args.orderId)) === 1;

  if (isLast && !args.allowCancel) {
    throw domainError("VALIDATION", {
      cancelsOrder: true,
      message:
        "Es el único producto de la orden: quitarlo la cancela. Confirmá la cancelación.",
    });
  }

  await tx.execute(sql`
    DELETE FROM order_items WHERE id = ${args.orderItemId}`);

  // Se libera después de borrar el renglón; ver la cancelación de abajo.
  if (item.variantId) {
    await release(tx, {
      variantId: item.variantId,
      quantity: item.quantity,
      orderId: args.orderId,
      actorUserId: args.actorUserId,
      note: `Se quitó «${describeItem(item)}» de la orden`,
    });
  }

  if (isLast) {
    // El renglón ya se borró, así que `cancelOrder` no tiene nada que
    // liberar. Al revés, se liberaría dos veces.
    await cancelOrder(tx, {
      orderId: args.orderId,
      actorUserId: args.actorUserId,
      reason:
        args.reason ??
        `Se quitó «${describeItem(item)}», que era el único producto de la orden`,
    });
    await recomputeTotal(tx, args.orderId);
    return { orderCancelled: true };
  }

  await recomputeTotal(tx, args.orderId);
  await logEdit(tx, {
    orderId: args.orderId,
    reason: args.reason ?? `Se quitó «${describeItem(item)}»`,
    actorUserId: args.actorUserId,
  });

  return { orderCancelled: false };
}

export async function decreaseQuantity(
  tx: Transaction,
  args: ItemContext & { newQuantity: number; reason?: string | null },
): Promise<void> {
  if (!Number.isInteger(args.newQuantity) || args.newQuantity < 1) {
    // Bajar a cero sería quitar el ítem, y podría cancelar la orden sin preguntar.
    throw domainError("VALIDATION", {
      message:
        "La cantidad tiene que ser de uno para arriba. Para sacarlo del todo, quitá el producto.",
    });
  }

  await requireActiveOrder(tx, args.orderId);
  const item = await readItem(tx, args);

  if (args.newQuantity > item.quantity) {
    // Subir tiene que reservar: es `increaseQuantity`.
    throw domainError("VALIDATION", {
      message: `No se pueden agregar unidades desde acá: la orden tiene ${item.quantity} y solo se puede bajar.`,
    });
  }

  const fewer = item.quantity - args.newQuantity;
  if (fewer === 0) return;

  await tx.execute(sql`
    UPDATE order_items SET quantity = ${args.newQuantity}
     WHERE id = ${args.orderItemId}`);

  if (item.variantId) {
    await release(tx, {
      variantId: item.variantId,
      quantity: fewer,
      orderId: args.orderId,
      actorUserId: args.actorUserId,
      note: `«${describeItem(item)}» pasó de ${item.quantity} a ${args.newQuantity}`,
    });
  }

  await recomputeTotal(tx, args.orderId);
  await logEdit(tx, {
    orderId: args.orderId,
    reason:
      args.reason ??
      `«${describeItem(item)}» pasó de ${item.quantity} a ${args.newQuantity}`,
    actorUserId: args.actorUserId,
  });
}

const MAX_PER_LINE = 9999;

function requirePositiveQuantity(quantity: number, label: string): void {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_PER_LINE) {
    throw domainError("VALIDATION", {
      message: `${label} tiene que ser un número de 1 a ${MAX_PER_LINE}.`,
    });
  }
}

/** Si la reserva no alcanza, el `INSUFFICIENT_STOCK` dice cuál es y cuántas quedan. */
async function reserveOrExplain(
  tx: Transaction,
  args: {
    variantId: string;
    quantity: number;
    orderId: string;
    actorUserId?: string | null;
    note: string;
    name: string;
  },
): Promise<void> {
  try {
    await reserve(tx, {
      variantId: args.variantId,
      quantity: args.quantity,
      orderId: args.orderId,
      actorUserId: args.actorUserId,
      note: args.note,
    });
  } catch (e: unknown) {
    if (!isDomainError(e) || e.code !== "INSUFFICIENT_STOCK") throw e;

    const [row] = await tx.execute<{ available: number }>(sql`
      SELECT stock_total - reserved_stock AS available
        FROM product_variants WHERE id = ${args.variantId}`);
    const left = row?.available ?? 0;

    throw domainError("INSUFFICIENT_STOCK", {
      variantId: args.variantId,
      message:
        left > 0
          ? `Solo ${left === 1 ? "queda 1 unidad" : `quedan ${left} unidades`} de «${args.name}», y hacen falta ${args.quantity}. Si va a entrar mercadería, cargá el stock primero.`
          : `No queda stock de «${args.name}». Si va a entrar mercadería, cargá el stock primero.`,
    });
  }
}

/** Reserva la diferencia; las unidades nuevas van al precio del renglón. */
export async function increaseQuantity(
  tx: Transaction,
  args: ItemContext & { newQuantity: number },
): Promise<void> {
  requirePositiveQuantity(args.newQuantity, "La cantidad");

  await requireActiveOrder(tx, args.orderId);
  const item = await readItem(tx, args);

  if (args.newQuantity < item.quantity) {
    throw domainError("VALIDATION", {
      message: `Esto solo sube: la orden tiene ${item.quantity}. Para bajar, usá el botón de quitar unidades.`,
    });
  }

  const extra = args.newQuantity - item.quantity;
  if (extra === 0) return;

  // Variante borrada: no hay contador donde reservar.
  if (!item.variantId) {
    throw domainError("VALIDATION", {
      message: `«${describeItem(item)}» ya no está en el catálogo, así que no se le pueden sumar unidades.`,
    });
  }

  const changeNote = `«${describeItem(item)}» pasó de ${item.quantity} a ${args.newQuantity}`;

  await reserveOrExplain(tx, {
    variantId: item.variantId,
    quantity: extra,
    orderId: args.orderId,
    actorUserId: args.actorUserId,
    note: changeNote,
    name: describeItem(item),
  });

  await tx.execute(sql`
    UPDATE order_items SET quantity = ${args.newQuantity}
     WHERE id = ${args.orderItemId}`);

  await recomputeTotal(tx, args.orderId);
  await logEdit(tx, {
    orderId: args.orderId,
    reason: changeNote,
    actorUserId: args.actorUserId,
  });
}

export type AddResult = {
  /** `true` si la variante ya estaba y se sumó sobre su renglón. */
  mergedIntoLine: boolean;
  quantity: number;
};

/**
 * Si la variante ya está, suma sobre su renglón y a su precio; si no, entra
 * un renglón nuevo al precio vigente.
 */
export async function addItem(
  tx: Transaction,
  args: {
    orderId: string;
    variantId: string;
    quantity: number;
    actorUserId?: string | null;
  },
): Promise<AddResult> {
  requirePositiveQuantity(args.quantity, "La cantidad");
  await requireActiveOrder(tx, args.orderId);

  // Una orden manual puede tener la misma variante en dos renglones: el más viejo.
  const [existing] = await tx.execute<{ id: string; quantity: number }>(sql`
    SELECT id, quantity
      FROM order_items
     WHERE order_id = ${args.orderId} AND variant_id = ${args.variantId}
     ORDER BY created_at, id
     LIMIT 1`);

  if (existing) {
    const quantity = existing.quantity + args.quantity;
    await increaseQuantity(tx, {
      orderId: args.orderId,
      orderItemId: existing.id,
      actorUserId: args.actorUserId,
      newQuantity: quantity,
    });
    return { mergedIntoLine: true, quantity };
  }

  const [v] = await tx.execute<{
    productName: string;
    brandName: string;
    colorName: string | null;
    finalPrice: string;
  }>(sql`
    SELECT p.name        AS "productName",
           b.name        AS "brandName",
           c.name        AS "colorName",
           p.final_price AS "finalPrice"
      FROM product_variants v
      JOIN products p    ON p.id = v.product_id
      JOIN brands b      ON b.id = p.brand_id
      LEFT JOIN variant_colors c ON c.variant_id = v.id
     WHERE v.id = ${args.variantId}`);

  if (!v) throw domainError("NOT_FOUND");

  const name = v.colorName
    ? `${v.productName} (${v.colorName})`
    : v.productName;

  await reserveOrExplain(tx, {
    variantId: args.variantId,
    quantity: args.quantity,
    orderId: args.orderId,
    actorUserId: args.actorUserId,
    note: `Se agregó «${name}» ×${args.quantity}`,
    name,
  });

  await tx.execute(sql`
    INSERT INTO order_items
      (order_id, variant_id, product_name, brand_name, color_name,
       unit_price, quantity)
    VALUES
      (${args.orderId}, ${args.variantId}, ${v.productName}, ${v.brandName},
       ${v.colorName}, ${v.finalPrice}, ${args.quantity})`);

  await recomputeTotal(tx, args.orderId);
  await logEdit(tx, {
    orderId: args.orderId,
    reason: `Se agregó «${name}» ×${args.quantity}`,
    actorUserId: args.actorUserId,
  });

  return { mergedIntoLine: false, quantity: args.quantity };
}
