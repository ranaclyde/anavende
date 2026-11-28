import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test } from "vitest";

import { db } from "@/db";
import { isDomainError } from "@/lib/errors";
import { addItem, increaseQuantity } from "@/modules/orders/edit";
import { finalizeOrder } from "@/modules/orders/statuses";
import { counters, cleanCatalog, createVariant } from "@/tests/support/catalog";
import {
  statusHistory,
  cleanOrders,
  readOrderRows,
  readOrderTotal,
  createActiveOrder,
} from "@/tests/support/orders";

/**
 * Sumar a una orden activa (RF-22 · TS §8.1, §8.2). La reserva puede no
 * entrar, y entonces nada queda a medias: ni renglón, ni cantidad, ni historial.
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

/** Una orden de un renglón: 2 unidades reservadas de una variante con 10. */
async function createOrderFor(stock = 10, quantity = 2) {
  const v = await createVariant({ total: stock, reserved: quantity });
  const { orderId } = await createActiveOrder([
    { variantId: v.variantId, quantity, unitPrice: "1500.00" },
  ]);
  await db.execute(sql`
    UPDATE orders SET total = '3000.00' WHERE id = ${orderId}`);
  const [row] = await readOrderRows(orderId);
  return { orderId, variantId: v.variantId, itemId: row.id };
}

describe("subir la cantidad de un renglón", () => {
  test("reserva sólo la diferencia y recalcula el total", async () => {
    const { orderId, variantId, itemId } = await createOrderFor();

    await inTransaction((tx) =>
      increaseQuantity(tx, { orderId, orderItemId: itemId, newQuantity: 5 }),
    );

    // De 2 a 5 son tres unidades más, no cinco: la reserva vieja ya estaba.
    expect(await counters(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 5,
    });
    expect(await readOrderTotal(orderId)).toBe("7500.00");
    expect((await readOrderRows(orderId))[0].quantity).toBe(5);
  });

  test("las unidades nuevas van al precio del renglón, no al del catálogo", async () => {
    const { orderId, itemId } = await createOrderFor();

    // El producto del apoyo vale $1000 y este renglón se acordó a $1500: lo
    // que el comprador vio y aceptó es $1500, y sumar no cambia el trato.
    await inTransaction((tx) =>
      increaseQuantity(tx, { orderId, orderItemId: itemId, newQuantity: 3 }),
    );

    const [row] = await db.execute<{ unitPrice: string }>(sql`
      SELECT unit_price AS "unitPrice" FROM order_items WHERE order_id = ${orderId}`);
    expect(row.unitPrice).toBe("1500.00");
    expect(await readOrderTotal(orderId)).toBe("4500.00");
  });

  test("queda en el historial con quién y qué pasó", async () => {
    const { orderId, itemId } = await createOrderFor();

    await inTransaction((tx) =>
      increaseQuantity(tx, {
        orderId,
        orderItemId: itemId,
        newQuantity: 4,
        actorUserId: null,
      }),
    );

    const rows = await statusHistory(orderId);
    expect(rows.at(-1)).toMatchObject({
      fromStatus: "activa",
      toStatus: "activa",
    });
    expect(rows.at(-1)!.reason).toMatch(/pasó de 2 a 4/);
  });

  test("sin stock no sube, y dice cuántas quedan", async () => {
    // 4 en total con 2 reservadas por esta orden: quedan 2 disponibles.
    const { orderId, variantId, itemId } = await createOrderFor(4, 2);

    const error = await inTransaction((tx) =>
      increaseQuantity(tx, { orderId, orderItemId: itemId, newQuantity: 9 }),
    ).catch((e: unknown) => e);

    expect(isDomainError(error) && error.code).toBe("INSUFFICIENT_STOCK");
    // RF-22 pide que se diga cuánto hay: sin ese número, quien lee no sabe
    // si pedir menos o cargar stock.
    expect(String((error as Error).message)).toContain("2 unidades");

    expect(await counters(variantId)).toEqual({
      stockTotal: 4,
      reservedStock: 2,
    });
    expect((await readOrderRows(orderId))[0].quantity).toBe(2);
    expect(await readOrderTotal(orderId)).toBe("3000.00");
    expect(await statusHistory(orderId)).toHaveLength(1);
  });

  test("bajar desde acá no se puede: para eso está reducir", async () => {
    const { orderId, itemId } = await createOrderFor();

    const error = await inTransaction((tx) =>
      increaseQuantity(tx, { orderId, orderItemId: itemId, newQuantity: 1 }),
    ).catch((e: unknown) => e);

    expect(isDomainError(error) && error.code).toBe("VALIDATION");
  });

  test("sobre una orden que ya no está activa, nada (RF-13)", async () => {
    const { orderId, variantId, itemId } = await createOrderFor();
    await inTransaction((tx) => finalizeOrder(tx, { orderId }));

    const error = await inTransaction((tx) =>
      increaseQuantity(tx, { orderId, orderItemId: itemId, newQuantity: 5 }),
    ).catch((e: unknown) => e);

    expect(isDomainError(error) && error.code).toBe("INVALID_ORDER_STATE");
    // Finalizar dejó 8 en stock y la reserva consumida; nada se movió después.
    expect(await counters(variantId)).toEqual({
      stockTotal: 8,
      reservedStock: 0,
    });
  });
});

describe("agregar un producto que no estaba", () => {
  test("lo suma al precio vigente del catálogo y lo reserva", async () => {
    const { orderId } = await createOrderFor();
    const newVariant = await createVariant({ total: 6 });

    const r = await inTransaction((tx) =>
      addItem(tx, {
        orderId,
        variantId: newVariant.variantId,
        quantity: 2,
      }),
    );

    expect(r).toEqual({ mergedIntoLine: false, quantity: 2 });
    expect(await counters(newVariant.variantId)).toEqual({
      stockTotal: 6,
      reservedStock: 2,
    });

    // El producto del apoyo vale $1000: entra a ese precio, no al del otro
    // renglón, y queda congelado (RN-12).
    const rows = await readOrderRows(orderId);
    expect(rows).toHaveLength(2);
    expect(await readOrderTotal(orderId)).toBe("5000.00");

    const history = await statusHistory(orderId);
    expect(history.at(-1)!.reason).toMatch(/Se agregó/);
  });

  test("si ya está en la orden, suma sobre su renglón y no crea otro", async () => {
    const { orderId, variantId, itemId } = await createOrderFor();

    const r = await inTransaction((tx) =>
      addItem(tx, { orderId, variantId, quantity: 3 }),
    );

    // RF-22: como el carrito (RF-08). Dos líneas del mismo color serían la
    // misma cosa contada dos veces.
    expect(r).toEqual({ mergedIntoLine: true, quantity: 5 });
    const rows = await readOrderRows(orderId);
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(itemId);
    expect(rows[0].quantity).toBe(5);
    // Y al precio del renglón, no al del catálogo: $1500, no $1000.
    expect(await readOrderTotal(orderId)).toBe("7500.00");
    expect(await counters(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 5,
    });
  });

  test("sin stock no se agrega, y no queda el renglón a medias", async () => {
    const { orderId } = await createOrderFor();
    const outOfStock = await createVariant({ total: 1 });

    const error = await inTransaction((tx) =>
      addItem(tx, { orderId, variantId: outOfStock.variantId, quantity: 4 }),
    ).catch((e: unknown) => e);

    expect(isDomainError(error) && error.code).toBe("INSUFFICIENT_STOCK");
    expect(String((error as Error).message)).toContain("queda 1 unidad");

    expect(await readOrderRows(orderId)).toHaveLength(1);
    expect(await readOrderTotal(orderId)).toBe("3000.00");
    expect(await counters(outOfStock.variantId)).toEqual({
      stockTotal: 1,
      reservedStock: 0,
    });
  });

  test("con el stock en cero lo dice sin hablar de unidades que quedan", async () => {
    const { orderId } = await createOrderFor();
    const soldOut = await createVariant({ total: 0 });

    const error = await inTransaction((tx) =>
      addItem(tx, { orderId, variantId: soldOut.variantId, quantity: 1 }),
    ).catch((e: unknown) => e);

    expect(String((error as Error).message)).toContain("No queda stock");
  });

  test("una variante que no existe corta todo", async () => {
    const { orderId } = await createOrderFor();

    const error = await inTransaction((tx) =>
      addItem(tx, {
        orderId,
        variantId: "00000000-0000-0000-0000-000000000000",
        quantity: 1,
      }),
    ).catch((e: unknown) => e);

    expect(isDomainError(error) && error.code).toBe("NOT_FOUND");
    expect(await readOrderRows(orderId)).toHaveLength(1);
  });

  test("a una orden finalizada no se le agrega nada (RF-13)", async () => {
    const { orderId } = await createOrderFor();
    const newVariant = await createVariant({ total: 6 });
    await inTransaction((tx) => finalizeOrder(tx, { orderId }));

    const error = await inTransaction((tx) =>
      addItem(tx, { orderId, variantId: newVariant.variantId, quantity: 1 }),
    ).catch((e: unknown) => e);

    expect(isDomainError(error) && error.code).toBe("INVALID_ORDER_STATE");
    expect(await counters(newVariant.variantId)).toEqual({
      stockTotal: 6,
      reservedStock: 0,
    });
  });

  test("cantidad cero o disparatada se rechaza antes de tocar nada", async () => {
    const { orderId } = await createOrderFor();
    const newVariant = await createVariant({ total: 6 });

    for (const quantity of [0, -3, 10_000, 1.5]) {
      const error = await inTransaction((tx) =>
        addItem(tx, {
          orderId,
          variantId: newVariant.variantId,
          quantity,
        }),
      ).catch((e: unknown) => e);
      expect(isDomainError(error) && error.code).toBe("VALIDATION");
    }

    expect(await counters(newVariant.variantId)).toMatchObject({
      reservedStock: 0,
    });
  });
});
