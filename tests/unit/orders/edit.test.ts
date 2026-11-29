import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test } from "vitest";

import { db } from "@/db";
import { removeItem, decreaseQuantity } from "@/modules/orders/edit";
import { finalizeOrder } from "@/modules/orders/statuses";
import {
  counters,
  cleanCatalog,
  stockMovements,
  createVariant,
} from "@/tests/support/catalog";
import { twoAtOnce } from "@/tests/support/concurrency";
import {
  readOrderStatus,
  statusHistory,
  cleanOrders,
  readOrderRows,
  readOrderTotal,
  createActiveOrder,
  createSingleItemOrder,
} from "@/tests/support/orders";

/** Edición de una orden activa. RF-22 · §8.1. */

afterEach(async () => {
  await cleanOrders();
  await cleanCatalog();
});

function inTransaction<T>(
  fn: (tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) => Promise<T>,
): Promise<T> {
  return db.transaction(fn);
}

/** Una orden de dos renglones, con las dos reservas puestas. */
async function createTwoItemOrder() {
  const a = await createVariant({ total: 10, reserved: 2 });
  const b = await createVariant({ total: 10, reserved: 5 });
  const { orderId } = await createActiveOrder([
    { variantId: a.variantId, quantity: 2, unitPrice: "1500.00" },
    { variantId: b.variantId, quantity: 5, unitPrice: "200.00" },
  ]);
  // El total lo pone quien crea la orden; el andamiaje no pasa por §8.4.
  await db.execute(sql`
    UPDATE orders SET total = '4000.00' WHERE id = ${orderId}`);
  const rows = await readOrderRows(orderId);
  return { orderId, a, b, rows };
}

describe("quitar un ítem", () => {
  test("libera la reserva, recalcula el total y lo anota", async () => {
    const { orderId, a, b, rows } = await createTwoItemOrder();

    const result = await inTransaction((tx) =>
      removeItem(tx, { orderId, orderItemId: rows[0].id }),
    );

    expect(result.orderCancelled).toBe(false);
    expect((await readOrderStatus(orderId)).status).toBe("activa");

    // RF-22: vuelven a estar disponibles de inmediato.
    expect(await counters(a.variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 0,
    });
    expect(await stockMovements(a.variantId)).toMatchObject([
      { type: "liberacion", quantity: -2 },
    ]);

    expect(await counters(b.variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 5,
    });
    expect(await readOrderRows(orderId)).toHaveLength(1);

    // 5 × 200.00, sumado en SQL sobre lo que quedó.
    expect(await readOrderTotal(orderId)).toBe("1000.00");

    expect(await statusHistory(orderId)).toMatchObject([
      { fromStatus: null, toStatus: "activa" },
      { fromStatus: "activa", toStatus: "activa" },
    ]);
  });

  test("el motivo del historial dice qué producto se quitó", async () => {
    const { orderId, rows } = await createTwoItemOrder();

    await inTransaction((tx) =>
      removeItem(tx, { orderId, orderItemId: rows[0].id }),
    );

    const [, edit] = await statusHistory(orderId);
    expect(edit.reason).toContain("Producto de prueba");
  });
});

describe("quitar el último ítem", () => {
  test("sin confirmar, no hace nada y avisa que cancelaría", async () => {
    const { orderId, variantId } = await createSingleItemOrder({
      total: 10,
      quantity: 3,
    });
    const [row] = await readOrderRows(orderId);

    const failure = (await inTransaction((tx) =>
      removeItem(tx, { orderId, orderItemId: row.id }),
    ).catch((e: unknown) => e)) as {
      code: string;
      details?: Record<string, unknown>;
    };

    expect(failure.code).toBe("VALIDATION");
    // La pantalla necesita saber POR QUÉ se negó para poder preguntar.
    expect(failure.details).toMatchObject({ cancelsOrder: true });

    expect(await readOrderRows(orderId)).toHaveLength(1);
    expect(await counters(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 3,
    });
    expect((await readOrderStatus(orderId)).status).toBe("activa");
  });

  test("confirmando, la orden queda cancelada y la reserva se suelta UNA vez", async () => {
    const { orderId, variantId } = await createSingleItemOrder({
      total: 10,
      quantity: 3,
    });
    const [row] = await readOrderRows(orderId);

    const result = await inTransaction((tx) =>
      removeItem(tx, {
        orderId,
        orderItemId: row.id,
        allowCancel: true,
      }),
    );

    expect(result.orderCancelled).toBe(true);

    const order = await readOrderStatus(orderId);
    expect(order.status).toBe("cancelada");
    expect(order.cancelledAt).not.toBeNull();

    // UNA sola liberación: si la cancelación volviera a recorrer los ítems,
    // liberaría de nuevo lo ya soltado.
    expect(await counters(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 0,
    });
    expect(await stockMovements(variantId)).toHaveLength(1);

    expect(await readOrderTotal(orderId)).toBe("0.00");
    expect(await statusHistory(orderId)).toMatchObject([
      { fromStatus: null, toStatus: "activa" },
      { fromStatus: "activa", toStatus: "cancelada" },
    ]);
  });
});

describe("reducir la cantidad", () => {
  test("libera sólo la diferencia y recalcula", async () => {
    const { orderId, variantId } = await createSingleItemOrder({
      total: 20,
      quantity: 8,
    });
    const [row] = await readOrderRows(orderId);

    await inTransaction((tx) =>
      decreaseQuantity(tx, {
        orderId,
        orderItemId: row.id,
        newQuantity: 3,
      }),
    );

    expect(await counters(variantId)).toEqual({
      stockTotal: 20,
      reservedStock: 3,
    });
    expect(await stockMovements(variantId)).toMatchObject([
      { type: "liberacion", quantity: -5, reservedAfter: 3 },
    ]);

    expect((await readOrderRows(orderId))[0].quantity).toBe(3);
    // El andamiaje pone 1000.00 de precio unitario.
    expect(await readOrderTotal(orderId)).toBe("3000.00");
  });

  test("bajar a uno se puede; bajar a cero es quitar, y son cosas distintas", async () => {
    const { orderId } = await createSingleItemOrder({ total: 10, quantity: 4 });
    const [row] = await readOrderRows(orderId);

    await inTransaction((tx) =>
      decreaseQuantity(tx, {
        orderId,
        orderItemId: row.id,
        newQuantity: 1,
      }),
    );
    expect((await readOrderRows(orderId))[0].quantity).toBe(1);

    // Colarse a la cancelación por un cero sería cancelar sin preguntar.
    await expect(
      inTransaction((tx) =>
        decreaseQuantity(tx, {
          orderId,
          orderItemId: row.id,
          newQuantity: 0,
        }),
      ),
    ).rejects.toMatchObject({ code: "VALIDATION" });
  });

  test("agregar unidades no se puede desde acá", async () => {
    const { orderId, variantId } = await createSingleItemOrder({
      total: 10,
      quantity: 2,
    });
    const [row] = await readOrderRows(orderId);

    await expect(
      inTransaction((tx) =>
        decreaseQuantity(tx, {
          orderId,
          orderItemId: row.id,
          newQuantity: 5,
        }),
      ),
    ).rejects.toMatchObject({ code: "VALIDATION" });

    expect(await counters(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 2,
    });
  });

  test("dejar la misma cantidad no ensucia el libro ni el historial", async () => {
    const { orderId, variantId } = await createSingleItemOrder({
      total: 10,
      quantity: 4,
    });
    const [row] = await readOrderRows(orderId);

    await inTransaction((tx) =>
      decreaseQuantity(tx, {
        orderId,
        orderItemId: row.id,
        newQuantity: 4,
      }),
    );

    expect(await stockMovements(variantId)).toHaveLength(0);
    expect(await statusHistory(orderId)).toHaveLength(1);
  });
});

describe("sólo órdenes activas", () => {
  test("una finalizada no se edita", async () => {
    const { orderId } = await createSingleItemOrder({ total: 10, quantity: 2 });
    const [row] = await readOrderRows(orderId);
    await inTransaction((tx) => finalizeOrder(tx, { orderId }));

    await expect(
      inTransaction((tx) =>
        removeItem(tx, {
          orderId,
          orderItemId: row.id,
          allowCancel: true,
        }),
      ),
    ).rejects.toMatchObject({ code: "INVALID_ORDER_STATE" });

    await expect(
      inTransaction((tx) =>
        decreaseQuantity(tx, {
          orderId,
          orderItemId: row.id,
          newQuantity: 1,
        }),
      ),
    ).rejects.toMatchObject({ code: "INVALID_ORDER_STATE" });
  });

  test("un renglón de otra orden no se toca con el id de esta", async () => {
    // Sin el `order_id` en el WHERE del renglón, mandar el id de un ítem
    // ajeno editaría esa otra orden con los permisos de esta.
    const ownOrder = await createSingleItemOrder({ total: 10, quantity: 1 });
    const foreignOrder = await createSingleItemOrder({
      total: 10,
      quantity: 1,
    });
    const [foreignRow] = await readOrderRows(foreignOrder.orderId);

    await expect(
      inTransaction((tx) =>
        removeItem(tx, {
          orderId: ownOrder.orderId,
          orderItemId: foreignRow.id,
          allowCancel: true,
        }),
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    expect(await readOrderRows(foreignOrder.orderId)).toHaveLength(1);
    expect(await counters(foreignOrder.variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 1,
    });
  });
});

test("editar mientras se finaliza: gana una sola", async () => {
  // Sin el FOR UPDATE sobre la orden, entre leer «está activa» y liberar la
  // reserva la otra transacción la finaliza: se descontaría el stock por la
  // cantidad vieja Y además se liberaría una reserva que la venta ya consumió.
  const { orderId, variantId } = await createSingleItemOrder({
    total: 10,
    quantity: 4,
  });
  const [row] = await readOrderRows(orderId);

  const results = await twoAtOnce(
    (tx) => finalizeOrder(tx, { orderId }),
    (tx) =>
      decreaseQuantity(tx, {
        orderId,
        orderItemId: row.id,
        newQuantity: 1,
      }),
  );

  expect(results[0].status).toBe("fulfilled");
  expect(results[1]).toMatchObject({
    status: "rejected",
    reason: { code: "INVALID_ORDER_STATE" },
  });

  expect(await counters(variantId)).toEqual({
    stockTotal: 6,
    reservedStock: 0,
  });
  expect(await stockMovements(variantId)).toMatchObject([
    { type: "venta", quantity: -4 },
  ]);
});
