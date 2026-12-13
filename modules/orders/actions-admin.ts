"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { action } from "@/lib/action";
import { claimActionKey } from "@/lib/action-keys";
import { domainError } from "@/lib/errors";
import {
  addItem,
  increaseQuantity,
  removeItem,
  decreaseQuantity,
} from "@/modules/orders/edit";
import { cancelOrder, finalizeOrder } from "@/modules/orders/statuses";
import { orderIdByNumber } from "@/modules/orders/queries-admin";
import {
  adminCancelInput,
  adminOrderInput,
} from "@/modules/orders/schemas-admin";

const orderItemInput = z.object({
  orderNumber: z.number().int().positive(),
  /** El renglón, no la variante: una orden puede repetir producto y color. */
  itemId: z.uuid(),
});

async function orderIdOr404(orderNumber: number): Promise<string> {
  const orderId = await orderIdByNumber(orderNumber);
  if (!orderId) throw domainError("NOT_FOUND");
  return orderId;
}

/**
 * `cancelIfLast` autoriza cancelar la orden si el renglón es el único
 * (RF-22). Lo decide el dominio y no la pantalla: otra pestaña pudo haber
 * quitado los demás renglones entre que se pintó y llegó el clic.
 */
export const removeOrderItem = action
  // Opcional y no `default(false)`: con `default` el tipo de entrada exigiría
  // el campo. No mandarlo es no autorizar la cancelación.
  .input(orderItemInput.extend({ cancelIfLast: z.boolean().optional() }))
  .auth("admin")
  .handler(async ({ input, ctx }) => {
    const orderId = await orderIdOr404(input.orderNumber);

    const result = await db.transaction((tx) =>
      removeItem(tx, {
        orderId,
        orderItemId: input.itemId,
        actorUserId: ctx.session.profile.id,
        allowCancel: input.cancelIfLast,
      }),
    );

    refresh();
    return result;
  });

/** Sólo baja; que la cantidad sea menor lo valida el dominio contra la base. */
export const decreaseItemQuantity = action
  .input(orderItemInput.extend({ quantity: z.number().int().min(1).max(9999) }))
  .auth("admin")
  .handler(async ({ input, ctx }) => {
    const orderId = await orderIdOr404(input.orderNumber);

    await db.transaction((tx) =>
      decreaseQuantity(tx, {
        orderId,
        orderItemId: input.itemId,
        newQuantity: input.quantity,
        actorUserId: ctx.session.profile.id,
      }),
    );

    refresh();
    return { quantity: input.quantity };
  });

export const finalizeOrderFromAdmin = action
  .input(adminOrderInput)
  .auth("admin")
  .handler(async ({ input, ctx }) => {
    const orderId = await orderIdOr404(input.orderNumber);

    await db.transaction((tx) =>
      finalizeOrder(tx, { orderId, actorUserId: ctx.session.profile.id }),
    );

    refresh();
    return { orderNumber: input.orderNumber };
  });

/**
 * La cancelación de la vendedora; el arrepentimiento del comprador es
 * `cancelMyOrder`. El motivo lo ve el comprador en el detalle de su compra.
 */
export const cancelOrderFromAdmin = action
  .input(adminCancelInput)
  .auth("admin")
  .handler(async ({ input, ctx }) => {
    const orderId = await orderIdOr404(input.orderNumber);

    await db.transaction((tx) =>
      cancelOrder(tx, {
        orderId,
        actorUserId: ctx.session.profile.id,
        // Vacío es `null`: un `reason = ''` se leería como «hay motivo».
        reason: input.reason || null,
      }),
    );

    refresh();
    return { orderNumber: input.orderNumber };
  });

/** Puede volver con `INSUFFICIENT_STOCK`, con un mensaje que dice cuántas quedan. */
export const increaseItemQuantity = action
  .input(orderItemInput.extend({ quantity: z.number().int().min(1).max(9999) }))
  .auth("admin")
  .handler(async ({ input, ctx }) => {
    const orderId = await orderIdOr404(input.orderNumber);

    await db.transaction((tx) =>
      increaseQuantity(tx, {
        orderId,
        orderItemId: input.itemId,
        newQuantity: input.quantity,
        actorUserId: ctx.session.profile.id,
      }),
    );

    refresh();
    return { quantity: input.quantity };
  });

/**
 * Viaja la variante: si ya está en la orden, el dominio suma sobre su renglón.
 * Con la clave de un envío anterior no suma otra vez (TS §8.5).
 */
export const addOrderItem = action
  .input(
    z.object({
      idempotencyKey: z.uuid(),
      orderNumber: z.number().int().positive(),
      variantId: z.uuid(),
      quantity: z.number().int().min(1).max(9999),
    }),
  )
  .auth("admin")
  .handler(async ({ input, ctx }) => {
    const orderId = await orderIdOr404(input.orderNumber);

    const result = await db.transaction(async (tx) => {
      if (!(await claimActionKey(tx, input.idempotencyKey, "addOrderItem"))) {
        return { repeated: true as const };
      }
      const added = await addItem(tx, {
        orderId,
        variantId: input.variantId,
        quantity: input.quantity,
        actorUserId: ctx.session.profile.id,
      });
      return { ...added, repeated: false as const };
    });

    refresh();
    return result;
  });
