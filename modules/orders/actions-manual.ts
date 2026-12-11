"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { action } from "@/lib/action";
import type { ShippingAddressSnapshot } from "@/db/schema/orders";
import { insertManualOrder } from "@/modules/orders/manual";
import {
  findCustomersForOrder,
  findVariantsForOrder,
} from "@/modules/orders/queries-manual";
import {
  manualOrderSchema,
  type ValidManualOrder,
} from "@/modules/orders/schemas-manual";
import { storedLocation } from "@/modules/users/addresses/schemas";

const searchInput = z.object({
  q: z.string().trim().max(80),
});

export const searchVariants = action
  .input(searchInput)
  .auth("admin")
  .handler(async ({ input }) => ({
    results: await findVariantsForOrder(input.q),
  }));

export const searchCustomers = action
  .input(searchInput)
  .auth("admin")
  .handler(async ({ input }) => ({
    results: await findCustomersForOrder(input.q),
  }));

/** Con retiro devuelve `null`, que es lo que marca la orden como retiro (`delivery.ts`). */
function orderAddress(input: ValidManualOrder): ShippingAddressSnapshot | null {
  if (input.delivery !== "envio" || !input.address) return null;

  // Vacío es `null`, no la cadena vacía.
  const d = input.address;
  return {
    recipientName: d.recipientName,
    phone: d.phone,
    street: d.street,
    number: d.number,
    apartment: d.apartment || null,
    notes: d.notes || null,
    ...storedLocation({
      locality: d.locality,
      otherLocality: d.otherLocality ?? null,
      otherProvince: d.otherProvince,
    }),
  };
}

/** La clave es del envío: un reintento sin red no crea otra orden (TS §8.5). */
export const createManualOrder = action
  .input(manualOrderSchema.and(z.object({ idempotencyKey: z.uuid() })))
  .auth("admin")
  .handler(async ({ input, ctx }) => {
    const order = await insertManualOrder({
      idempotencyKey: input.idempotencyKey,
      createdBy: ctx.session.profile.id,
      userId: input.accountId ?? null,
      status: input.status,
      saleDate: input.saleDate ?? null,
      customerName: input.name,
      customerEmail: input.email || null,
      customerPhone: input.phone,
      address: orderAddress(input),
      notes: input.notes || null,
      items: input.items.map((i) => ({
        variantId: i.variantId,
        quantity: i.quantity,
        unitPrice: i.price,
      })),
    });

    refresh();
    return { orderNumber: order.orderNumber };
  });
