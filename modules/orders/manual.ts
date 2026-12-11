import "server-only";

import { sql, type SQL } from "drizzle-orm";

import { db } from "@/db";
import type { ShippingAddressSnapshot } from "@/db/schema/orders";
import { domainError, isDomainError } from "@/lib/errors";
import { todayInArgentina, TIME_ZONE } from "@/lib/dates";
import type { Money } from "@/lib/money";
import { isDuplicate } from "@/modules/orders/create";
import { reserve, sell, type Transaction } from "@/modules/stock/operations";

/**
 * Alta de una orden manual (RF-24): sin carrito ni reconfirmación, con el
 * precio que pone la vendedora y sin clave de idempotencia. Si nace
 * finalizada, vende sin pasar por la reserva y el stock puede quedar negativo (§5.4).
 */

type ManualItem = {
  variantId: string;
  quantity: number;
  /** El acordado, que puede no ser el del catálogo. */
  unitPrice: Money;
};

type ManualOrderData = {
  /** La del envío: un reintento con la misma devuelve la orden ya creada (§8.5). */
  idempotencyKey: string;
  createdBy: string;
  userId: string | null;
  status: "activa" | "finalizada";
  /** `AAAA-MM-DD`, solo si nace finalizada. `null` u hoy es «ahora». */
  saleDate?: string | null;
  customerName: string;
  customerEmail: string | null;
  customerPhone: string;
  /** `null` es retiro. */
  address: ShippingAddressSnapshot | null;
  notes: string | null;
  items: readonly ManualItem[];
};

type VariantSnapshot = {
  variantId: string;
  productName: string;
  brandName: string;
  colorName: string | null;
};

async function variantSnapshots(
  tx: Transaction,
  ids: readonly string[],
): Promise<Map<string, VariantSnapshot>> {
  const rows = await tx.execute<VariantSnapshot>(sql`
    SELECT v.id        AS "variantId",
           p.name      AS "productName",
           b.name      AS "brandName",
           c.name      AS "colorName"
      FROM product_variants v
      JOIN products p    ON p.id = v.product_id
      JOIN brands b      ON b.id = p.brand_id
      LEFT JOIN variant_colors c ON c.variant_id = v.id
     WHERE v.id IN (${sql.join(
       ids.map((id) => sql`${id}::uuid`),
       sql`, `,
     )})`);

  return new Map([...rows].map((f) => [f.variantId, f]));
}

/**
 * El `finalized_at`: hoy es `now()`; un día anterior, ese día a las 12:00 de
 * Argentina, que no cambia de día con ninguna zona horaria (§5.6).
 */
function soldAtSql(data: ManualOrderData): SQL {
  if (data.status !== "finalizada") return sql`NULL`;

  const today = todayInArgentina();
  const date = data.saleDate;
  if (!date || date === today) return sql`now()`;

  if (date > today) {
    throw domainError("VALIDATION", {
      message: "La fecha de la venta no puede ser futura.",
    });
  }
  return sql`(${date}::date + time '12:00') AT TIME ZONE ${TIME_ZONE}`;
}

type CreatedManualOrder = {
  orderId: string;
  orderNumber: number;
  alreadyExisted: boolean;
};

async function findManualByKey(
  key: string,
): Promise<CreatedManualOrder | null> {
  const [row] = await db.execute<{ id: string; orderNumber: number }>(sql`
    SELECT id, order_number AS "orderNumber"
      FROM orders WHERE idempotency_key = ${key} AND origin = 'manual'`);

  return row
    ? { orderId: row.id, orderNumber: row.orderNumber, alreadyExisted: true }
    : null;
}

/**
 * Abre su propia transacción: la orden entera, o ninguna. La clave sigue a
 * la del checkout (§8.5): el atajo de antes no alcanza con dos a la vez, y
 * a la que pierde la frena el índice único; la ganadora se relee afuera.
 */
export async function insertManualOrder(
  data: ManualOrderData,
): Promise<CreatedManualOrder> {
  const existing = await findManualByKey(data.idempotencyKey);
  if (existing) return existing;

  try {
    return await insertNew(data);
  } catch (e) {
    if (isDuplicate(e)) {
      const winner = await findManualByKey(data.idempotencyKey);
      if (winner) return winner;
    }
    throw e;
  }
}

async function insertNew(data: ManualOrderData): Promise<CreatedManualOrder> {
  if (data.items.length === 0) {
    throw domainError("VALIDATION", {
      message: "Agregá al menos un producto a la orden.",
    });
  }

  // Por `variant_id`, para evitar deadlocks (§8.3).
  const items = [...data.items].sort((a, b) =>
    a.variantId < b.variantId ? -1 : a.variantId > b.variantId ? 1 : 0,
  );

  return db.transaction(async (tx) => {
    const catalog = await variantSnapshots(
      tx,
      items.map((i) => i.variantId),
    );

    const missing = items.find((i) => !catalog.has(i.variantId));
    if (missing) {
      throw domainError("NOT_FOUND", {
        message:
          "Uno de los productos de la orden ya no está en el catálogo. " +
          "Quitalo de la lista y volvé a buscarlo.",
      });
    }

    const [order] = await tx.execute<{ id: string; orderNumber: number }>(sql`
      INSERT INTO orders
        (user_id, origin, status, customer_name, customer_email,
         customer_phone, shipping_address, notes, created_by, finalized_at,
         idempotency_key)
      VALUES
        (${data.userId}, 'manual', ${data.status}, ${data.customerName},
         ${data.customerEmail}, ${data.customerPhone},
         ${data.address ? JSON.stringify(data.address) : null}::jsonb,
         ${data.notes}, ${data.createdBy},
         ${soldAtSql(data)}, ${data.idempotencyKey})
      RETURNING id, order_number AS "orderNumber"`);

    for (const item of items) {
      const v = catalog.get(item.variantId)!;

      await tx.execute(sql`
        INSERT INTO order_items
          (order_id, variant_id, product_name, brand_name, color_name,
           unit_price, quantity)
        VALUES
          (${order.id}, ${item.variantId}, ${v.productName}, ${v.brandName},
           ${v.colorName}, ${item.unitPrice}, ${item.quantity})`);

      await moveStock(tx, {
        status: data.status,
        item,
        name: v.colorName
          ? `${v.productName} (${v.colorName.toLowerCase()})`
          : v.productName,
        orderId: order.id,
        actorUserId: data.createdBy,
      });
    }

    // En SQL: un `reduce` en JavaScript perdería centavos (§7.1).
    await tx.execute(sql`
      UPDATE orders
         SET total = (SELECT COALESCE(SUM(subtotal), 0)
                        FROM order_items WHERE order_id = ${order.id})
       WHERE id = ${order.id}`);

    // Una sola fila: si nace finalizada, nunca estuvo activa.
    await tx.execute(sql`
      INSERT INTO order_status_history
        (order_id, from_status, to_status, actor_user_id)
      VALUES (${order.id}, NULL, ${data.status}, ${data.createdBy})`);

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      alreadyExisted: false,
    };
  });
}

/**
 * Activa reserva, y sin stock libre falla (no es el «advierte sin bloquear» de
 * RF-24). Finalizada vende sin reserva y el total puede quedar negativo.
 */
async function moveStock(
  tx: Transaction,
  args: {
    status: "activa" | "finalizada";
    item: ManualItem;
    name: string;
    orderId: string;
    actorUserId: string;
  },
): Promise<void> {
  const common = {
    variantId: args.item.variantId,
    quantity: args.item.quantity,
    orderId: args.orderId,
    actorUserId: args.actorUserId,
  };

  try {
    if (args.status === "activa") {
      await reserve(tx, { ...common, note: "Orden manual" });
    } else {
      await sell(tx, {
        ...common,
        fromReservation: false,
        note: "Orden manual finalizada",
      });
    }
  } catch (e: unknown) {
    if (!isDomainError(e) || e.code !== "INSUFFICIENT_STOCK") throw e;

    throw domainError("INSUFFICIENT_STOCK", {
      variantId: args.item.variantId,
      message:
        args.status === "activa"
          ? `No hay stock libre suficiente de «${args.name}» para reservarlo. ` +
            "Si la venta ya se hizo, cargala como finalizada; si no, ajustá el stock primero."
          : `Esa cantidad de «${args.name}» dejaría el stock por debajo de lo ` +
            "reservado en órdenes activas. Resolvé esas órdenes primero.",
    });
  }
}
