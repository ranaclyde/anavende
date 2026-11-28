import "server-only";

import { sql } from "drizzle-orm";

import { domainError } from "@/lib/errors";
import {
  restock,
  revertRestock,
  type Transaction,
} from "@/modules/stock/operations";

/**
 * Devoluciones (RF-25, TECHNICAL-SPEC §5.7). El `FOR UPDATE` sobre la orden
 * pone en fila dos devoluciones simultáneas: si no, las dos leerían la misma
 * suma de lo ya devuelto y entre ambas superarían lo vendido.
 */

export type ReturnItemInput = {
  orderItemId: string;
  quantity: number;
  /** `false` = defectuoso: se registra y no vuelve al stock. */
  restocks: boolean;
  reason?: string | null;
};

export type ReturnData = {
  orderId: string;
  /** Obligatorio: `returns.reason` es NOT NULL (§5.7). */
  reason: string;
  createdBy?: string | null;
  items: readonly ReturnItemInput[];
};

type SoldLine = {
  orderItemId: string;
  variantId: string | null;
  sold: number;
  productName: string;
  alreadyReturned: number;
};

async function requireFinalizedOrder(
  tx: Transaction,
  orderId: string,
): Promise<void> {
  const [order] = await tx.execute<{ status: string }>(sql`
    SELECT status FROM orders WHERE id = ${orderId} FOR UPDATE`);

  if (!order) throw domainError("NOT_FOUND");

  if (order.status !== "finalizada") {
    throw domainError("INVALID_ORDER_STATE", {
      currentStatus: order.status,
      message:
        "Solo se registran devoluciones sobre órdenes finalizadas. Una orden " +
        "que todavía no se entregó se edita o se cancela.",
    });
  }
}

/** `r.status = 'registrada'`: lo anulado deja de contar contra el tope. */
async function soldLines(
  tx: Transaction,
  orderId: string,
  ids: readonly string[],
): Promise<Map<string, SoldLine>> {
  const rows = await tx.execute<SoldLine>(sql`
    SELECT oi.id           AS "orderItemId",
           oi.variant_id   AS "variantId",
           oi.quantity     AS "sold",
           oi.product_name AS "productName",
           COALESCE((
             SELECT SUM(ri.quantity)::int
               FROM return_items ri
               JOIN returns r ON r.id = ri.return_id
              WHERE ri.order_item_id = oi.id
                AND r.status = 'registrada'
           ), 0) AS "alreadyReturned"
      FROM order_items oi
     WHERE oi.order_id = ${orderId}
       AND oi.id IN ${sql`(${sql.join(
         ids.map((id) => sql`${id}`),
         sql`, `,
       )})`}`);

  return new Map(rows.map((f) => [f.orderItemId, f]));
}

export async function insertReturn(
  tx: Transaction,
  data: ReturnData,
): Promise<{ returnId: string }> {
  if (data.items.length === 0) {
    throw domainError("VALIDATION", {
      message: "Elegí al menos un producto para devolver.",
    });
  }

  const ids = data.items.map((i) => i.orderItemId);
  if (new Set(ids).size !== ids.length) {
    // Dos renglones del mismo ítem se validarían por separado contra el mismo
    // tope y pasarían los dos.
    throw domainError("VALIDATION", {
      message: "Hay un producto repetido. Poné una sola línea por producto.",
    });
  }

  for (const item of data.items) {
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw domainError("VALIDATION", {
        message: "La cantidad a devolver tiene que ser de uno para arriba.",
      });
    }
  }

  await requireFinalizedOrder(tx, data.orderId);

  const soldByItem = await soldLines(tx, data.orderId, ids);

  for (const item of data.items) {
    const line = soldByItem.get(item.orderItemId);
    // El `order_id` en la consulta impide devolver contra una orden ajena.
    if (!line) throw domainError("NOT_FOUND");

    const returnable = line.sold - line.alreadyReturned;

    if (item.quantity > returnable) {
      throw domainError("RETURN_EXCEEDS_SOLD", {
        orderItemId: item.orderItemId,
        sold: line.sold,
        alreadyReturned: line.alreadyReturned,
        message:
          line.alreadyReturned > 0
            ? `De «${line.productName}» se vendieron ${line.sold} y ya se devolvieron ${line.alreadyReturned}: quedan ${returnable} por devolver.`
            : `De «${line.productName}» se vendieron ${line.sold}: no se puede devolver más que eso.`,
      });
    }
  }

  const [returnRow] = await tx.execute<{ id: string }>(sql`
    INSERT INTO returns (order_id, reason, created_by)
    VALUES (${data.orderId}, ${data.reason}, ${data.createdBy ?? null})
    RETURNING id`);

  // Ordenado por variante (§8.3 regla 2): dos devoluciones que tocan las
  // mismas variantes en distinto orden se trabarían mutuamente.
  const sorted = [...data.items].sort((a, b) =>
    (soldByItem.get(a.orderItemId)?.variantId ?? "").localeCompare(
      soldByItem.get(b.orderItemId)?.variantId ?? "",
    ),
  );

  for (const item of sorted) {
    const line = soldByItem.get(item.orderItemId)!;

    await tx.execute(sql`
      INSERT INTO return_items
        (return_id, order_item_id, quantity, restocks, reason)
      VALUES
        (${returnRow.id}, ${item.orderItemId}, ${item.quantity},
         ${item.restocks}, ${item.reason ?? null})`);

    if (item.restocks && line.variantId) {
      await restock(tx, {
        variantId: line.variantId,
        quantity: item.quantity,
        returnId: returnRow.id,
        actorUserId: data.createdBy,
        note: "Devolución con reposición",
      });
    }
  }

  return { returnId: returnRow.id };
}

/** Solo se revierte lo que había repuesto; lo defectuoso nunca entró al stock. */
export async function markReturnVoided(
  tx: Transaction,
  args: { returnId: string; voidReason: string; actorUserId?: string | null },
): Promise<void> {
  // Condicional: de dos anulaciones simultáneas, la perdedora no revierte el
  // stock por segunda vez.
  const rows = await tx.execute<{ id: string }>(sql`
    UPDATE returns
       SET status = 'anulada',
           void_reason = ${args.voidReason},
           voided_at = now()
     WHERE id = ${args.returnId}
       AND status = 'registrada'
    RETURNING id`);

  if (rows.length === 0) {
    const [current] = await tx.execute<{ status: string }>(sql`
      SELECT status FROM returns WHERE id = ${args.returnId}`);

    if (!current) throw domainError("NOT_FOUND");

    throw domainError("INVALID_ORDER_STATE", {
      currentStatus: current.status,
      message: "Esa devolución ya está anulada. Actualizá la página.",
    });
  }

  const restocked = await tx.execute<{
    variantId: string | null;
    quantity: number;
  }>(sql`
    SELECT oi.variant_id AS "variantId", ri.quantity
      FROM return_items ri
      JOIN order_items oi ON oi.id = ri.order_item_id
     WHERE ri.return_id = ${args.returnId}
       AND ri.restocks
     ORDER BY oi.variant_id`);

  for (const item of restocked) {
    if (!item.variantId) continue;

    await revertRestock(tx, {
      variantId: item.variantId,
      quantity: item.quantity,
      returnId: args.returnId,
      actorUserId: args.actorUserId,
      note: "Devolución anulada",
    });
  }
}
