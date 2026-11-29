import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test } from "vitest";

import { db } from "@/db";
import { DomainError } from "@/lib/errors";
import {
  TRANSITIONS,
  cancelOrder,
  finalizeOrder,
  isTransitionAllowed,
} from "@/modules/orders/statuses";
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
  createActiveOrder,
  createSingleItemOrder,
} from "@/tests/support/orders";

/**
 * La máquina de estados de la orden (RF-13, RF-23 · §5.6): transiciones,
 * historial y que dos simultáneas no descuenten el stock dos veces.
 */

afterEach(async () => {
  await cleanOrders();
  await cleanCatalog();
});

function inTransaction<T>(
  fn: (tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) => Promise<T>,
): Promise<T> {
  return db.transaction(fn);
}

describe("la tabla de RF-13", () => {
  test("desde activa se sale para los dos lados", () => {
    expect(isTransitionAllowed("activa", "finalizada")).toBe(true);
    expect(isTransitionAllowed("activa", "cancelada")).toBe(true);
  });

  test("finalizada y cancelada no van a ningún lado", () => {
    expect(TRANSITIONS.finalizada).toEqual([]);
    expect(TRANSITIONS.cancelada).toEqual([]);
    expect(isTransitionAllowed("finalizada", "cancelada")).toBe(false);
    expect(isTransitionAllowed("cancelada", "finalizada")).toBe(false);
    expect(isTransitionAllowed("finalizada", "activa")).toBe(false);
  });
});

describe("finalizeOrder", () => {
  test("descuenta el stock real, suelta la reserva y deja fecha", async () => {
    const { orderId, variantId } = await createSingleItemOrder({
      total: 10,
      quantity: 3,
    });

    await inTransaction((tx) =>
      finalizeOrder(tx, { orderId, reason: "Entregada en mano" }),
    );

    const order = await readOrderStatus(orderId);
    expect(order.status).toBe("finalizada");
    expect(order.finalizedAt).not.toBeNull();
    expect(order.cancelledAt).toBeNull();

    // 10 − 3 de total, y la reserva de esas 3 se soltó en el mismo paso.
    expect(await counters(variantId)).toEqual({
      stockTotal: 7,
      reservedStock: 0,
    });

    const ledger = await stockMovements(variantId);
    expect(ledger).toMatchObject([
      { type: "venta", quantity: -3, stockAfter: 7, reservedAfter: 0 },
    ]);
    // El asiento tiene que poder decir de qué orden salió.
    expect(ledger[0].orderId).toBe(orderId);
  });

  test("escribe en el historial con el motivo y de dónde venía", async () => {
    const { orderId } = await createSingleItemOrder({ total: 5, quantity: 1 });

    await inTransaction((tx) =>
      finalizeOrder(tx, { orderId, reason: "Pagó por transferencia" }),
    );

    expect(await statusHistory(orderId)).toMatchObject([
      { fromStatus: null, toStatus: "activa" },
      {
        fromStatus: "activa",
        toStatus: "finalizada",
        reason: "Pagó por transferencia",
      },
    ]);
  });

  test("varios ítems se descuentan todos", async () => {
    const a = await createVariant({ total: 10, reserved: 2 });
    const b = await createVariant({ total: 4, reserved: 4 });
    const { orderId } = await createActiveOrder([
      { variantId: a.variantId, quantity: 2 },
      { variantId: b.variantId, quantity: 4 },
    ]);

    await inTransaction((tx) => finalizeOrder(tx, { orderId }));

    expect(await counters(a.variantId)).toEqual({
      stockTotal: 8,
      reservedStock: 0,
    });
    expect(await counters(b.variantId)).toEqual({
      stockTotal: 0,
      reservedStock: 0,
    });
  });

  test("un ítem cuya variante ya no existe no rompe la finalización", async () => {
    // `order_items.variant_id` es ON DELETE SET NULL (§5.6): si esto
    // reventara, la orden quedaría trabada para siempre.
    const { orderId, variantId } = await createSingleItemOrder({
      total: 6,
      quantity: 2,
    });
    await db.execute(sql`
      UPDATE order_items SET variant_id = NULL WHERE order_id = ${orderId}`);

    await inTransaction((tx) => finalizeOrder(tx, { orderId }));

    expect((await readOrderStatus(orderId)).status).toBe("finalizada");
    expect(await counters(variantId)).toEqual({
      stockTotal: 6,
      reservedStock: 2,
    });
  });
});

describe("cancelOrder", () => {
  test("suelta la reserva sin tocar el stock real", async () => {
    const { orderId, variantId } = await createSingleItemOrder({
      total: 10,
      quantity: 3,
    });

    await inTransaction((tx) =>
      cancelOrder(tx, { orderId, reason: "El comprador se arrepintió" }),
    );

    const order = await readOrderStatus(orderId);
    expect(order.status).toBe("cancelada");
    expect(order.cancelledAt).not.toBeNull();
    expect(order.finalizedAt).toBeNull();

    expect(await counters(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 0,
    });
    expect(await stockMovements(variantId)).toMatchObject([
      { type: "liberacion", quantity: -3, stockAfter: 10, reservedAfter: 0 },
    ]);
  });

  test("lo liberado vuelve a estar disponible para otro", async () => {
    const { orderId, variantId } = await createSingleItemOrder({
      total: 1,
      quantity: 1,
    });

    await inTransaction((tx) => cancelOrder(tx, { orderId }));

    const { stockTotal, reservedStock } = await counters(variantId);
    expect(stockTotal - reservedStock).toBe(1);
  });
});

describe("las transiciones que no existen", () => {
  test("finalizar dos veces: la segunda es INVALID_ORDER_STATE", async () => {
    const { orderId, variantId } = await createSingleItemOrder({
      total: 10,
      quantity: 3,
    });

    await inTransaction((tx) => finalizeOrder(tx, { orderId }));

    const failure = (await inTransaction((tx) =>
      finalizeOrder(tx, { orderId }),
    ).catch((e: unknown) => e)) as DomainError;

    expect(failure).toBeInstanceOf(DomainError);
    expect(failure.code).toBe("INVALID_ORDER_STATE");
    expect(failure.details).toMatchObject({ currentStatus: "finalizada" });

    expect(await counters(variantId)).toEqual({
      stockTotal: 7,
      reservedStock: 0,
    });
    expect(await stockMovements(variantId)).toHaveLength(1);
  });

  test("cancelar una finalizada no se puede", async () => {
    const { orderId } = await createSingleItemOrder({ total: 5, quantity: 1 });
    await inTransaction((tx) => finalizeOrder(tx, { orderId }));

    await expect(
      inTransaction((tx) => cancelOrder(tx, { orderId })),
    ).rejects.toMatchObject({ code: "INVALID_ORDER_STATE" });
  });

  test("finalizar una cancelada tampoco", async () => {
    const { orderId } = await createSingleItemOrder({ total: 5, quantity: 1 });
    await inTransaction((tx) => cancelOrder(tx, { orderId }));

    await expect(
      inTransaction((tx) => finalizeOrder(tx, { orderId })),
    ).rejects.toMatchObject({ code: "INVALID_ORDER_STATE" });
  });

  test("una orden inexistente es NOT_FOUND, no un estado inválido", async () => {
    await expect(
      inTransaction((tx) =>
        finalizeOrder(tx, {
          orderId: "00000000-0000-0000-0000-000000000000",
        }),
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  test("el rechazo no deja nada escrito", async () => {
    const { orderId, variantId } = await createSingleItemOrder({
      total: 5,
      quantity: 2,
    });
    await inTransaction((tx) => cancelOrder(tx, { orderId }));

    const before = await statusHistory(orderId);
    await inTransaction((tx) => finalizeOrder(tx, { orderId })).catch(
      () => undefined,
    );

    expect(await statusHistory(orderId)).toEqual(before);
    expect(await counters(variantId)).toEqual({
      stockTotal: 5,
      reservedStock: 0,
    });
  });
});

describe("dos administradoras al mismo tiempo", () => {
  test("dos «Finalizar» simultáneos descuentan el stock UNA vez", async () => {
    // Con un SELECT para chequear el estado y un UPDATE después, las dos
    // pasarían el chequeo y venderían las mismas unidades.
    const { orderId, variantId } = await createSingleItemOrder({
      total: 10,
      quantity: 4,
    });

    // Solapadas de verdad: la segunda llega al UPDATE mientras la primera
    // todavía no commiteó, y se queda esperando el bloqueo de la fila.
    const results = await twoAtOnce(
      (tx) => finalizeOrder(tx, { orderId }),
      (tx) => finalizeOrder(tx, { orderId }),
    );

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toMatchObject({
      code: "INVALID_ORDER_STATE",
    });

    expect(await counters(variantId)).toEqual({
      stockTotal: 6,
      reservedStock: 0,
    });
    expect(await stockMovements(variantId)).toHaveLength(1);
    expect(await statusHistory(orderId)).toHaveLength(2);
  });

  test("finalizar y cancelar a la vez: gana uno solo", async () => {
    const { orderId, variantId } = await createSingleItemOrder({
      total: 8,
      quantity: 3,
    });

    const results = await twoAtOnce(
      (tx) => finalizeOrder(tx, { orderId }),
      (tx) => cancelOrder(tx, { orderId }),
    );

    // La que llegó primero gana; la otra se despierta y ve una orden que ya
    // no está activa.
    expect(results[0].status).toBe("fulfilled");
    expect(results[1]).toMatchObject({
      status: "rejected",
      reason: { code: "INVALID_ORDER_STATE" },
    });

    // UN solo movimiento: descontar y además liberar devolvería al stock algo
    // ya vendido.
    expect(await counters(variantId)).toEqual({
      stockTotal: 5,
      reservedStock: 0,
    });
    expect(await stockMovements(variantId)).toMatchObject([{ type: "venta" }]);
  });
});

test("si algo se cae después de la transición, se cae todo junto", async () => {
  const { orderId, variantId } = await createSingleItemOrder({
    total: 10,
    quantity: 2,
  });

  await expect(
    inTransaction(async (tx) => {
      await finalizeOrder(tx, { orderId });
      throw new Error("el email de aviso reventó");
    }),
  ).rejects.toThrow("el email de aviso reventó");

  expect((await readOrderStatus(orderId)).status).toBe("activa");
  expect(await counters(variantId)).toEqual({
    stockTotal: 10,
    reservedStock: 2,
  });
  expect(await statusHistory(orderId)).toHaveLength(1);
});
