import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { ShippingAddressSnapshot } from "@/db/schema/orders";
import { domainError, isDomainError } from "@/lib/errors";
import { compare, type Money } from "@/lib/money";
import { reserve } from "@/modules/stock/operations";

/**
 * Creación de orden desde el carrito: el procedimiento de TECHNICAL-SPEC §8.4.
 *
 * Abre su propia transacción, al revés que el resto del módulo: si pierde la
 * carrera del índice único de idempotencia, la transacción queda abortada y la
 * relectura de la orden ganadora tiene que hacerse afuera (§8.5).
 */

/** Lo que el comprador vio en el resumen (§8.4 paso 3). */
export type ExpectedItem = {
  variantId: string;
  /** El precio final, ya con descuento. */
  unitPrice: Money;
  quantity: number;
};

export type Delivery =
  { kind: "envio"; addressId: string } | { kind: "retiro" };

export type CheckoutData = {
  userId: string;
  idempotencyKey: string;
  delivery: Delivery;
  customerName: string;
  customerEmail: string | null;
  customerPhone: string;
  expected: readonly ExpectedItem[];
  /**
   * La casilla del checkout para la cuenta sin teléfono (§13.4). Solo se
   * guarda si la cuenta sigue sin uno: no pisa el de otra pestaña.
   */
  savePhoneToAccount?: boolean;
};

type CreatedOrder = {
  orderId: string;
  orderNumber: number;
  /** `true` si fue un reintento con la misma clave. */
  alreadyExisted: boolean;
};

type CartRow = {
  variantId: string;
  quantity: number;
  productName: string;
  brandName: string;
  colorName: string | null;
  finalPrice: Money;
  productIsActive: boolean;
  variantIsActive: boolean;
};

/** El 23505 de Postgres puede venir envuelto en `cause` por Drizzle. */
export function isDuplicate(e: unknown): boolean {
  let current: unknown = e;
  for (let i = 0; i < 5 && current; i++) {
    if (
      typeof current === "object" &&
      "code" in current &&
      (current as { code?: unknown }).code === "23505"
    ) {
      return true;
    }
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

/** Filtra por `user_id`: con la clave de otro no se puede ver una orden ajena. */
async function findByKey(
  key: string,
  userId: string,
): Promise<CreatedOrder | null> {
  const [row] = await db.execute<{ id: string; orderNumber: number }>(sql`
    SELECT id, order_number AS "orderNumber"
      FROM orders WHERE idempotency_key = ${key} AND user_id = ${userId}`);

  return row
    ? { orderId: row.id, orderNumber: row.orderNumber, alreadyExisted: true }
    : null;
}

export async function createOrderFromCart(
  data: CheckoutData,
): Promise<CreatedOrder> {
  // Atajo del reintento. No alcanza solo: dos peticiones simultáneas pasan
  // por acá sin encontrar nada, y las frena el índice único (ver el `catch`).
  const existing = await findByKey(data.idempotencyKey, data.userId);
  if (existing) return existing;

  try {
    return await db.transaction(async (tx) => {
      const [cart] = await tx.execute<{ id: string }>(sql`
        SELECT id FROM carts WHERE user_id = ${data.userId}`);

      if (!cart) {
        throw domainError("VALIDATION", {
          message: "Tu carrito está vacío. Agregá algo antes de confirmar.",
        });
      }

      // `FOR UPDATE OF ci`: solo el carrito; bloquear el catálogo trabaría a
      // toda la tienda. `ORDER BY variant_id` evita deadlocks (§8.3).
      const cartRows = [
        ...(await tx.execute<CartRow>(sql`
          SELECT ci.variant_id     AS "variantId",
                 ci.quantity,
                 p.name            AS "productName",
                 b.name            AS "brandName",
                 c.name            AS "colorName",
                 p.final_price     AS "finalPrice",
                 p.is_active       AS "productIsActive",
                 v.is_active       AS "variantIsActive"
            FROM cart_items ci
            JOIN product_variants v ON v.id = ci.variant_id
            JOIN products p         ON p.id = v.product_id
            JOIN brands b           ON b.id = p.brand_id
            LEFT JOIN variant_colors c ON c.variant_id = v.id
           WHERE ci.cart_id = ${cart.id}
           ORDER BY ci.variant_id
             FOR UPDATE OF ci`)),
      ];

      if (cartRows.length === 0) {
        throw domainError("VALIDATION", {
          message: "Tu carrito está vacío. Agregá algo antes de confirmar.",
        });
      }

      checkStillAsSeen(data.expected, cartRows);

      // Con retiro la dirección queda NULL, y eso marca la forma de entrega.
      const address =
        data.delivery.kind === "envio"
          ? await addressSnapshot(tx, data.userId, data.delivery.addressId)
          : null;

      const [order] = await tx.execute<{ id: string; orderNumber: number }>(sql`
        INSERT INTO orders
          (user_id, origin, status, customer_name, customer_email,
           customer_phone, shipping_address, idempotency_key)
        VALUES
          (${data.userId}, 'web', 'activa', ${data.customerName},
           ${data.customerEmail}, ${data.customerPhone},
           ${address ? JSON.stringify(address) : null}::jsonb,
           ${data.idempotencyKey})
        RETURNING id, order_number AS "orderNumber"`);

      for (const item of cartRows) {
        await tx.execute(sql`
          INSERT INTO order_items
            (order_id, variant_id, product_name, brand_name, color_name,
             unit_price, quantity)
          VALUES
            (${order.id}, ${item.variantId}, ${item.productName},
             ${item.brandName}, ${item.colorName}, ${item.finalPrice},
             ${item.quantity})`);

        // Si no alcanza, la excepción revierte la orden entera.
        await reserve(tx, {
          variantId: item.variantId,
          quantity: item.quantity,
          orderId: order.id,
          actorUserId: data.userId,
          note: "Orden confirmada",
        }).catch((e: unknown) => {
          // Mismo código, con el nombre del producto en el mensaje.
          if (isDomainError(e) && e.code === "INSUFFICIENT_STOCK") {
            const name = item.colorName
              ? `${item.productName} (${item.colorName.toLowerCase()})`
              : item.productName;
            throw domainError("INSUFFICIENT_STOCK", {
              variantId: item.variantId,
              message: `Ya no queda stock suficiente de «${name}». Revisá el resumen y confirmá otra vez.`,
            });
          }
          throw e;
        });
      }

      // En SQL: un `reduce` en JavaScript perdería centavos (§7.1).
      await tx.execute(sql`
        UPDATE orders
           SET total = (SELECT COALESCE(SUM(subtotal), 0)
                          FROM order_items WHERE order_id = ${order.id})
         WHERE id = ${order.id}`);

      await tx.execute(sql`
        INSERT INTO order_status_history (order_id, from_status, to_status)
        VALUES (${order.id}, NULL, 'activa')`);

      await tx.execute(sql`
        DELETE FROM cart_items WHERE cart_id = ${cart.id}`);

      if (data.savePhoneToAccount) {
        await tx.execute(sql`
          UPDATE user_profiles
             SET phone = ${data.customerPhone}, updated_at = now()
           WHERE id = ${data.userId} AND phone IS NULL`);
      }

      return {
        orderId: order.id,
        orderNumber: order.orderNumber,
        alreadyExisted: false,
      };
    });
  } catch (e) {
    // Otra petición con la misma clave ganó la carrera: se devuelve la suya.
    if (isDuplicate(e)) {
      const winner = await findByKey(data.idempotencyKey, data.userId);
      if (winner) return winner;
    }
    throw e;
  }
}

/**
 * La reconfirmación de §8.4 paso 3. Junta todas las diferencias, no la
 * primera; lo no disponible se avisa antes que un cambio de precio.
 */
function checkStillAsSeen(
  expected: readonly ExpectedItem[],
  cartRows: readonly CartRow[],
): void {
  const seenByVariant = new Map(expected.map((i) => [i.variantId, i]));

  const unavailable: { variantId: string; productName: string }[] = [];
  const priceChanges: {
    variantId: string;
    productName: string;
    seenPrice: Money;
    currentPrice: Money;
  }[] = [];
  const unseen: string[] = [];
  const quantityChanges: {
    variantId: string;
    seenQuantity: number;
    currentQuantity: number;
  }[] = [];

  for (const item of cartRows) {
    if (!item.productIsActive || !item.variantIsActive) {
      unavailable.push({
        variantId: item.variantId,
        productName: item.productName,
      });
      continue;
    }

    const seenItem = seenByVariant.get(item.variantId);

    if (seenItem === undefined) {
      // Agregado desde otra pestaña después de abrir el checkout.
      unseen.push(item.variantId);
      continue;
    }

    seenByVariant.delete(item.variantId);

    if (seenItem.quantity !== item.quantity) {
      quantityChanges.push({
        variantId: item.variantId,
        seenQuantity: seenItem.quantity,
        currentQuantity: item.quantity,
      });
    }

    if (compare(seenItem.unitPrice, item.finalPrice) !== 0) {
      priceChanges.push({
        variantId: item.variantId,
        productName: item.productName,
        seenPrice: seenItem.unitPrice,
        currentPrice: item.finalPrice,
      });
    }
  }

  if (unavailable.length > 0) {
    throw domainError("PRODUCT_UNAVAILABLE", {
      items: unavailable,
      message:
        unavailable.length === 1
          ? `«${unavailable[0].productName}» ya no está disponible. Sacalo del carrito y volvé a confirmar.`
          : "Algunos productos ya no están disponibles. Revisá el carrito y volvé a confirmar.",
    });
  }

  // Lo que sobró en `seenByVariant` se quitó del carrito. Agregados, quitados y
  // cantidades son el mismo aviso: el carrito no es el que estás mirando.
  if (
    unseen.length > 0 ||
    seenByVariant.size > 0 ||
    quantityChanges.length > 0
  ) {
    throw domainError("PRICE_CHANGED", {
      added: unseen,
      removed: [...seenByVariant.keys()],
      quantities: quantityChanges,
      message:
        "Tu carrito cambió mientras comprabas. Revisá el resumen y confirmá otra vez.",
    });
  }

  if (priceChanges.length > 0) {
    throw domainError("PRICE_CHANGED", { items: priceChanges });
  }
}

async function addressSnapshot(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  userId: string,
  addressId: string,
): Promise<ShippingAddressSnapshot> {
  // Sin el `user_id` se podría usar la dirección de otro cambiando el id (§13.8).
  const [d] = await tx.execute<ShippingAddressSnapshot>(sql`
    SELECT recipient_name AS "recipientName",
           phone,
           street,
           number,
           apartment,
           notes,
           city,
           province,
           postal_code AS "postalCode"
      FROM addresses
     WHERE id = ${addressId}
       AND user_id = ${userId}
       AND deleted_at IS NULL`);

  if (!d) throw domainError("NOT_FOUND");

  return d;
}
