import { sql } from "drizzle-orm";
import { afterEach, expect, test } from "vitest";

import { db } from "@/db";
import { finalizeOrder } from "@/modules/orders/statuses";
import {
  adjust,
  release,
  restock,
  reserve,
  revertRestock,
  sell,
} from "@/modules/stock/operations";
import { counters, cleanCatalog, createVariant } from "@/tests/support/catalog";
import { twoAtOnce } from "@/tests/support/concurrency";
import {
  cleanOrders,
  readOrderRows,
  createActiveOrder,
} from "@/tests/support/orders";
import { markReturnVoided, insertReturn } from "@/modules/returns/record";

/**
 * Compuerta F4: dos reservas simultáneas sobre la última unidad dan una orden
 * y un `INSUFFICIENT_STOCK`, nunca dos; y el libro mayor cuadra con los
 * contadores.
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

/**
 * El stock entra por `adjust()` y no escrito directo, como en el alta del
 * panel: el libro solo cuadra si también registra la primera carga.
 */
async function createVariantWithLedger(total: number): Promise<string> {
  const { variantId } = await createVariant({ total: 0 });
  if (total !== 0) {
    await inTransaction((tx) =>
      adjust(tx, { variantId, newTotal: total, note: "Carga inicial" }),
    );
  }
  return variantId;
}

test("COMPUERTA F4 — dos reservas sobre la última unidad: una gana, una falla", async () => {
  const variantId = await createVariantWithLedger(1);

  // Solapadas de verdad: la segunda llega al UPDATE mientras la primera
  // todavía no commiteó y se queda esperando el bloqueo de la fila. Cuando se
  // despierta, la fila ya cambió — ese es el instante que decide todo.
  const results = await twoAtOnce(
    (tx) => reserve(tx, { variantId, quantity: 1 }),
    (tx) => reserve(tx, { variantId, quantity: 1 }),
  );

  expect(results[0].status).toBe("fulfilled");
  expect(results[1]).toMatchObject({
    status: "rejected",
    reason: { code: "INSUFFICIENT_STOCK" },
  });

  // Si esto diera 2, se vendió dos veces la misma unidad.
  expect(await counters(variantId)).toEqual({
    stockTotal: 1,
    reservedStock: 1,
  });
  await expect(ledgerBalances(variantId)).resolves.toBe(true);
});

test("y con más de una unidad, entra el que cabe y no el que sobra", async () => {
  // Un «hay stock» sin condición dejaría pasar los dos pedidos de 2.
  const variantId = await createVariantWithLedger(3);

  const results = await twoAtOnce(
    (tx) => reserve(tx, { variantId, quantity: 2 }),
    (tx) => reserve(tx, { variantId, quantity: 2 }),
  );

  expect(results[0].status).toBe("fulfilled");
  expect(results[1]).toMatchObject({
    status: "rejected",
    reason: { code: "INSUFFICIENT_STOCK" },
  });
  expect(await counters(variantId)).toEqual({
    stockTotal: 3,
    reservedStock: 2,
  });
});

test("dos que sí entran no se estorban", async () => {
  // El bloqueo no puede rechazar lo legítimo.
  const variantId = await createVariantWithLedger(5);

  const results = await twoAtOnce(
    (tx) => reserve(tx, { variantId, quantity: 2 }),
    (tx) => reserve(tx, { variantId, quantity: 3 }),
  );

  expect(results.every((r) => r.status === "fulfilled")).toBe(true);
  expect(await counters(variantId)).toEqual({
    stockTotal: 5,
    reservedStock: 5,
  });
  await expect(ledgerBalances(variantId)).resolves.toBe(true);
});

/**
 * Devuelve `true` o falla diciendo qué no cerró: la suma de los movimientos
 * que mueven el total da `stock_total` (signo o cantidad mal asentados), y el
 * último asiento coincide con los contadores (un cambio hecho SIN asentar, que
 * la suma sola no ve).
 */
async function ledgerBalances(variantId: string): Promise<boolean> {
  const current = await counters(variantId);

  const [total] = await db.execute<{ total: number }>(sql`
    SELECT COALESCE(SUM(quantity), 0)::int AS total
      FROM stock_movements
     WHERE variant_id = ${variantId}
       AND type IN ('ajuste', 'venta', 'devolucion')`);

  expect(total.total).toBe(current.stockTotal);

  const [last] = await db.execute<{
    stockAfter: number;
    reservedAfter: number;
  }>(sql`
    SELECT stock_after AS "stockAfter", reserved_after AS "reservedAfter"
      FROM stock_movements
     WHERE variant_id = ${variantId}
     ORDER BY created_at DESC, id DESC
     LIMIT 1`);

  if (last) {
    expect({
      stockTotal: last.stockAfter,
      reservedStock: last.reservedAfter,
    }).toEqual(current);
  }

  return true;
}

test("el libro cuadra después de las seis operaciones seguidas", async () => {
  const { variantId } = await createVariant({ total: 0 });

  await inTransaction(async (tx) => {
    await adjust(tx, { variantId, newTotal: 20 });
    await reserve(tx, { variantId, quantity: 8 });
    await release(tx, { variantId, quantity: 3 });
    await sell(tx, { variantId, quantity: 5 });
    await restock(tx, { variantId, quantity: 2 });
    await revertRestock(tx, { variantId, quantity: 1 });
  });

  // 20 − 5 + 2 − 1 = 16, sin reservas colgadas.
  expect(await counters(variantId)).toEqual({
    stockTotal: 16,
    reservedStock: 0,
  });
  await expect(ledgerBalances(variantId)).resolves.toBe(true);
});

test("el libro cuadra después de una vida entera de la variante", async () => {
  // Todo por el módulo, incluida la corrección a mano en el medio.
  const variantId = await createVariantWithLedger(12);
  await inTransaction((tx) => reserve(tx, { variantId, quantity: 5 }));
  const { orderId } = await createActiveOrder([{ variantId, quantity: 5 }]);

  await inTransaction((tx) => finalizeOrder(tx, { orderId }));
  const [row] = await readOrderRows(orderId);

  const { returnId } = await inTransaction((tx) =>
    insertReturn(tx, {
      orderId,
      reason: "No era lo que esperaba",
      items: [{ orderItemId: row.id, quantity: 3, restocks: true }],
    }),
  );

  await inTransaction((tx) =>
    adjust(tx, { variantId, newTotal: 30, note: "Llegó mercadería" }),
  );

  await inTransaction((tx) =>
    markReturnVoided(tx, { returnId, voidReason: "Estaba mal cargada" }),
  );

  await inTransaction((tx) => reserve(tx, { variantId, quantity: 4 }));

  expect(await counters(variantId)).toEqual({
    stockTotal: 27, // 30 puesto a mano, menos las 3 que la anulación sacó
    reservedStock: 4,
  });
  await expect(ledgerBalances(variantId)).resolves.toBe(true);
});

test("un cambio hecho SIN asentar rompe el cuadre, que es lo que se le pide", async () => {
  // Un UPDATE suelto que se saltea `modules/stock` tiene que quedar delatado.
  const variantId = await createVariantWithLedger(10);
  await inTransaction((tx) => reserve(tx, { variantId, quantity: 2 }));
  await expect(ledgerBalances(variantId)).resolves.toBe(true);

  await db.execute(sql`
    UPDATE product_variants SET stock_total = 99 WHERE id = ${variantId}`);

  await expect(ledgerBalances(variantId)).rejects.toThrow();
});
