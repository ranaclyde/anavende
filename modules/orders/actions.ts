"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { action } from "@/lib/action";
import { domainError, isDomainError } from "@/lib/errors";
import { notifyInBackground } from "@/modules/orders/notify";
import { createOrderFromCart, type Delivery } from "@/modules/orders/create";
import { cancelOrder } from "@/modules/orders/statuses";
import { myOrderId } from "@/modules/orders/queries";
import { checkoutSchema, type CheckoutInput } from "@/modules/orders/schemas";
import { isEmailConfirmed } from "@/modules/users/verification";

/**
 * Confirmar el pedido (TECHNICAL-SPEC §8.4). El `userId` sale de la sesión,
 * nunca de la entrada.
 *
 * No llama a `refresh()`: refrescaría el checkout, que con el carrito vacío
 * redirige al carrito y compite con la navegación a la orden.
 */
export const confirmOrder = action
  .input(checkoutSchema)
  .auth("customer")
  .handler(async ({ input, ctx }) => {
    const { identity, profile } = ctx.session;

    // En la base y no en la sesión, que el usuario puede escribir.
    if (!(await isEmailConfirmed(profile.id))) {
      throw domainError("EMAIL_NOT_VERIFIED");
    }

    const order = await createOrderFromCart({
      userId: profile.id,
      idempotencyKey: input.idempotencyKey,
      delivery: chosenDelivery(input),
      customerName: input.name,
      customerEmail: identity.email ?? profile.email,
      customerPhone: input.phone,
      expected: input.expected,
      savePhoneToAccount: input.savePhone && profile.phone == null,
    }).catch((e: unknown) => {
      // El único NOT_FOUND posible es la dirección (borrada desde otra
      // pestaña): el aviso va en su campo.
      if (isDomainError(e) && e.code === "NOT_FOUND") {
        throw domainError("NOT_FOUND", {
          message: ADDRESS_GONE,
          fields: {
            properties: { addressId: { errors: [ADDRESS_GONE] } },
          },
        });
      }
      throw e;
    });

    // Un reintento idempotente devuelve la orden existente: no se avisa de nuevo.
    if (!order.alreadyExisted) notifyInBackground(order.orderId);

    return { orderNumber: order.orderNumber };
  });

const ADDRESS_GONE =
  "Esa dirección ya no está en tu libreta. Elegí otra o cargá una nueva.";

function chosenDelivery(input: CheckoutInput): Delivery {
  if (input.delivery === "retiro") return { kind: "retiro" };
  // El esquema ya lo exige; esto es para el tipo.
  if (!input.addressId) throw domainError("VALIDATION");
  return { kind: "envio", addressId: input.addressId };
}

/** El arrepentimiento del comprador (RF-34): sin motivo, y solo sobre su orden. */
export const cancelMyOrder = action
  .input(z.object({ orderNumber: z.number().int().positive() }))
  .auth("customer")
  .handler(async ({ input, ctx }) => {
    const orderId = await myOrderId(ctx.session.profile.id, input.orderNumber);
    if (!orderId) throw domainError("NOT_FOUND");

    await db.transaction((tx) =>
      cancelOrder(tx, {
        orderId,
        // Que el autor sea el comprador distingue el arrepentimiento en el panel.
        actorUserId: ctx.session.profile.id,
      }),
    );

    refresh();
    return { cancelled: input.orderNumber };
  });
