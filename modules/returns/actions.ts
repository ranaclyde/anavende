"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { action } from "@/lib/action";
import { claimActionKey } from "@/lib/action-keys";
import { domainError } from "@/lib/errors";
import { orderIdByNumber } from "@/modules/orders/queries-admin";
import { markReturnVoided, insertReturn } from "@/modules/returns/record";
import { voidReturnInput, adminReturnInput } from "@/modules/returns/schemas";

// La lógica vive en `record.ts`; esto es la puerta: rol, validación,
// número de orden → `id` y `refresh()`.

/**
 * Que la orden esté finalizada lo exige `insertReturn`, donde está el
 * `FOR UPDATE`, y no esta puerta.
 */
/** Con la clave de un envío anterior no registra otra vez (TS §8.5). */
export const recordReturn = action
  .input(adminReturnInput.extend({ idempotencyKey: z.uuid() }))
  .auth("admin")
  .handler(async ({ input, ctx }) => {
    const orderId = await orderIdByNumber(input.orderNumber);
    if (!orderId) throw domainError("NOT_FOUND");

    const { returnId } = await db.transaction(async (tx) => {
      if (!(await claimActionKey(tx, input.idempotencyKey, "recordReturn"))) {
        return { returnId: null };
      }
      return insertReturn(tx, {
        orderId,
        reason: input.reason,
        createdBy: ctx.session.profile.id,
        items: input.items.map((item) => ({
          orderItemId: item.itemId,
          quantity: item.quantity,
          restocks: item.restocks,
          // Lo que repone no lleva motivo propio, aunque haya viajado uno
          // (escrito y desmarcado): describiría algo que no pasó.
          reason: item.restocks ? null : (item.reason ?? null),
        })),
      });
    });

    refresh();
    return { returnId };
  });

/**
 * Viaja el `id` de la devolución y no el número de la orden: se anula desde
 * el listado general.
 */
export const voidReturn = action
  .input(voidReturnInput)
  .auth("admin")
  .handler(async ({ input, ctx }) => {
    await db.transaction((tx) =>
      markReturnVoided(tx, {
        returnId: input.returnId,
        voidReason: input.reason,
        actorUserId: ctx.session.profile.id,
      }),
    );

    refresh();
    return { returnId: input.returnId };
  });
