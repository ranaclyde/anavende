import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test } from "vitest";

import { db } from "@/db";
import { DomainError } from "@/lib/errors";
import {
  adjust,
  release,
  restock,
  reserve,
  sell,
} from "@/modules/stock/operations";
import {
  counters,
  cleanCatalog,
  stockMovements,
  createVariant,
  createProduct,
} from "@/tests/support/catalog";

/**
 * Contra Postgres de verdad (TECHNICAL-SPEC §17.1): se prueban transacciones y
 * `CHECK`, que un mock aceptaría siempre. Cada bloque comprueba la operación y
 * su asiento en `stock_movements`, en la misma transacción.
 */

afterEach(cleanCatalog);

function inTransaction<T>(
  fn: (tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) => Promise<T>,
): Promise<T> {
  return db.transaction(fn);
}

describe("reserve", () => {
  test("sube la reserva, no toca el total, y lo asienta", async () => {
    const { variantId } = await createVariant({ total: 10 });

    await inTransaction((tx) => reserve(tx, { variantId, quantity: 3 }));

    expect(await counters(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 3,
    });

    const ledger = await stockMovements(variantId);
    expect(ledger).toHaveLength(1);
    expect(ledger[0]).toMatchObject({
      type: "reserva",
      // Con signo, sobre el contador que mueve: la reserva.
      quantity: 3,
      stockAfter: 10,
      reservedAfter: 3,
    });
  });

  test("la última unidad se puede reservar entera", async () => {
    const { variantId } = await createVariant({ total: 4, reserved: 3 });

    await inTransaction((tx) => reserve(tx, { variantId, quantity: 1 }));

    expect(await counters(variantId)).toEqual({
      stockTotal: 4,
      reservedStock: 4,
    });
  });

  test("sin disponible da INSUFFICIENT_STOCK y no deja rastro", async () => {
    const { variantId } = await createVariant({ total: 5, reserved: 4 });

    await expect(
      inTransaction((tx) => reserve(tx, { variantId, quantity: 2 })),
    ).rejects.toMatchObject({ code: "INSUFFICIENT_STOCK" });

    expect(await counters(variantId)).toEqual({
      stockTotal: 5,
      reservedStock: 4,
    });
    expect(await stockMovements(variantId)).toHaveLength(0);
  });

  test("lo que se reserva contra el total, no contra lo ya reservado", async () => {
    // Un total de 5 con 4 reservadas deja UNA disponible, no cinco. Es el
    // error clásico de mirar el contador equivocado.
    const { variantId } = await createVariant({ total: 5, reserved: 4 });

    await expect(
      inTransaction((tx) => reserve(tx, { variantId, quantity: 5 })),
    ).rejects.toBeInstanceOf(DomainError);

    await inTransaction((tx) => reserve(tx, { variantId, quantity: 1 }));
    expect(await counters(variantId)).toEqual({
      stockTotal: 5,
      reservedStock: 5,
    });
  });

  test("una variante que no existe es NOT_FOUND, no falta de stock", async () => {
    await expect(
      inTransaction((tx) =>
        reserve(tx, {
          variantId: "00000000-0000-0000-0000-000000000000",
          quantity: 1,
        }),
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("release", () => {
  test("baja la reserva y lo asienta con signo negativo", async () => {
    const { variantId } = await createVariant({ total: 10, reserved: 4 });

    await inTransaction((tx) =>
      release(tx, { variantId, quantity: 3, note: "Orden cancelada" }),
    );

    expect(await counters(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 1,
    });

    const ledger = await stockMovements(variantId);
    expect(ledger[0]).toMatchObject({
      type: "liberacion",
      quantity: -3,
      stockAfter: 10,
      reservedAfter: 1,
      note: "Orden cancelada",
    });
  });

  test("liberar más de lo reservado NO es un error de negocio", async () => {
    const { variantId } = await createVariant({ total: 10, reserved: 2 });

    // Significa que la orden y el stock se desincronizaron: se arregla, no se
    // muestra en pantalla.
    const failure = await inTransaction((tx) =>
      release(tx, { variantId, quantity: 3 }),
    ).catch((e: unknown) => e);

    expect(failure).toBeInstanceOf(Error);
    expect(failure).not.toBeInstanceOf(DomainError);
    expect(await counters(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 2,
    });
  });
});

describe("sell", () => {
  test("descuenta del total y libera la reserva de una", async () => {
    const { variantId } = await createVariant({ total: 10, reserved: 4 });

    await inTransaction((tx) => sell(tx, { variantId, quantity: 4 }));

    expect(await counters(variantId)).toEqual({
      stockTotal: 6,
      reservedStock: 0,
    });

    const ledger = await stockMovements(variantId);
    expect(ledger[0]).toMatchObject({
      type: "venta",
      quantity: -4,
      stockAfter: 6,
      reservedAfter: 0,
    });
  });

  test("vender sin reserva previa está mal y revienta", async () => {
    const { variantId } = await createVariant({ total: 10, reserved: 1 });

    const failure = await inTransaction((tx) =>
      sell(tx, { variantId, quantity: 3 }),
    ).catch((e: unknown) => e);

    expect(failure).toBeInstanceOf(Error);
    expect(failure).not.toBeInstanceOf(DomainError);
    expect(await counters(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 1,
    });
  });

  describe("la venta que nunca se reservó (RF-24)", () => {
    test("descuenta el total sin tocar la reserva", async () => {
      const { variantId } = await createVariant({ total: 10, reserved: 2 });

      await inTransaction((tx) =>
        sell(tx, { variantId, quantity: 3, fromReservation: false }),
      );

      expect(await counters(variantId)).toEqual({
        stockTotal: 7,
        reservedStock: 2,
      });
    });

    test("puede dejar el total NEGATIVO, y eso es lo correcto", async () => {
      // Sin CHECK de no-negatividad a propósito (§5.4): el negativo es una
      // discrepancia de una venta ya ocurrida, no un dato inválido.
      const { variantId } = await createVariant({ total: 1 });

      await inTransaction((tx) =>
        sell(tx, { variantId, quantity: 4, fromReservation: false }),
      );

      expect(await counters(variantId)).toEqual({
        stockTotal: -3,
        reservedStock: 0,
      });
    });

    test("le descuenta a SU variante y a ninguna otra", async () => {
      // La condición de `sell` es la única con un `OR`: sin paréntesis,
      // `WHERE id = X AND a OR b` actualiza otras variantes. Por eso el testigo.
      const sold = await createVariant({ total: 10 });
      const control = await createVariant({ total: 3 });

      await inTransaction((tx) =>
        sell(tx, {
          variantId: sold.variantId,
          quantity: 2,
          fromReservation: false,
        }),
      );

      expect(await counters(sold.variantId)).toEqual({
        stockTotal: 8,
        reservedStock: 0,
      });
      expect(await counters(control.variantId)).toEqual({
        stockTotal: 3,
        reservedStock: 0,
      });
    });

    test("pero no puede dejar el total por debajo de lo comprometido", async () => {
      // Las 6 reservadas ya tienen dueño. Sale como error de negocio, no como
      // violación de integridad que Sentry contaría como incidente.
      const { variantId } = await createVariant({ total: 10, reserved: 6 });

      await expect(
        inTransaction((tx) =>
          sell(tx, { variantId, quantity: 7, fromReservation: false }),
        ),
      ).rejects.toMatchObject({ code: "INSUFFICIENT_STOCK" });

      expect(await counters(variantId)).toEqual({
        stockTotal: 10,
        reservedStock: 6,
      });
    });
  });
});

describe("restock", () => {
  test("sube el total y lo asienta como devolución", async () => {
    const { variantId } = await createVariant({ total: 2 });

    await inTransaction((tx) => restock(tx, { variantId, quantity: 3 }));

    expect(await counters(variantId)).toEqual({
      stockTotal: 5,
      reservedStock: 0,
    });

    const ledger = await stockMovements(variantId);
    expect(ledger[0]).toMatchObject({
      type: "devolucion",
      quantity: 3,
      stockAfter: 5,
      reservedAfter: 0,
    });
  });

  test("repone sobre un total negativo y lo acerca a cero", async () => {
    const { variantId } = await createVariant({ total: -2 });

    await inTransaction((tx) => restock(tx, { variantId, quantity: 1 }));

    expect(await counters(variantId)).toEqual({
      stockTotal: -1,
      reservedStock: 0,
    });
  });
});

describe("adjust", () => {
  test("fija el total y asienta LA DIFERENCIA, no el número nuevo", async () => {
    const { variantId } = await createVariant({ total: 4 });

    await inTransaction((tx) =>
      adjust(tx, { variantId, newTotal: 7, note: "Recuento de caja" }),
    );

    expect(await counters(variantId)).toEqual({
      stockTotal: 7,
      reservedStock: 0,
    });

    const ledger = await stockMovements(variantId);
    expect(ledger[0]).toMatchObject({
      type: "ajuste",
      quantity: 3,
      stockAfter: 7,
      note: "Recuento de caja",
    });
  });

  test("un ajuste hacia abajo asienta un negativo", async () => {
    const { variantId } = await createVariant({ total: 9 });

    await inTransaction((tx) => adjust(tx, { variantId, newTotal: 2 }));

    const ledger = await stockMovements(variantId);
    expect(ledger[0]).toMatchObject({ quantity: -7, stockAfter: 2 });
  });

  test("guardar el mismo número no ensucia el libro", async () => {
    const { variantId } = await createVariant({ total: 5 });

    await inTransaction((tx) => adjust(tx, { variantId, newTotal: 5 }));

    expect(await stockMovements(variantId)).toHaveLength(0);
    expect(await counters(variantId)).toEqual({
      stockTotal: 5,
      reservedStock: 0,
    });
  });

  test("no puede bajar de lo reservado, y el mensaje dice cuánto hay", async () => {
    const { variantId } = await createVariant({ total: 10, reserved: 6 });

    const failure = (await inTransaction((tx) =>
      adjust(tx, { variantId, newTotal: 5 }),
    ).catch((e: unknown) => e)) as DomainError;

    expect(failure).toBeInstanceOf(DomainError);
    expect(failure.code).toBe("INSUFFICIENT_STOCK");
    expect(failure.message).toContain("6 unidades reservadas");
    expect(await counters(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 6,
    });
  });

  test("bajar hasta justo lo reservado sí se puede", async () => {
    const { variantId } = await createVariant({ total: 10, reserved: 6 });

    await inTransaction((tx) => adjust(tx, { variantId, newTotal: 6 }));

    expect(await counters(variantId)).toEqual({
      stockTotal: 6,
      reservedStock: 6,
    });
  });

  test("ajusta una variante recién insertada en la MISMA transacción", async () => {
    // Como el alta del panel: el `SELECT … FOR UPDATE` de `adjust()` tiene que
    // ver una fila que todavía no se commiteó.
    const productId = await createProduct();

    const variantId = await inTransaction(async (tx) => {
      const [newPassword] = await tx.execute<{ id: string }>(sql`
        INSERT INTO product_variants (product_id)
        VALUES (${productId}) RETURNING id`);

      await adjust(tx, {
        variantId: newPassword.id,
        newTotal: 12,
        note: "Stock inicial de la variante",
      });

      return newPassword.id;
    });

    expect(await counters(variantId)).toEqual({
      stockTotal: 12,
      reservedStock: 0,
    });
    expect(await stockMovements(variantId)).toMatchObject([
      { type: "ajuste", quantity: 12, stockAfter: 12 },
    ]);
  });

  test("un negativo escrito a mano es un error de tipeo, no una discrepancia", async () => {
    // RF-16. El negativo que acepta la columna (RF-24) lo produce una venta.
    const { variantId } = await createVariant({ total: 3 });

    await expect(
      inTransaction((tx) => adjust(tx, { variantId, newTotal: -1 })),
    ).rejects.toBeInstanceOf(TypeError);
  });
});

describe("lo que vale para las cinco", () => {
  test("la cantidad tiene que ser un entero positivo", async () => {
    const { variantId } = await createVariant({ total: 10 });

    for (const quantity of [0, -1, 1.5, Number.NaN]) {
      await expect(
        inTransaction((tx) => reserve(tx, { variantId, quantity })),
      ).rejects.toBeInstanceOf(TypeError);
    }
  });

  test("si la transacción se cae, el stock y el asiento se caen juntos", async () => {
    // §8.3 regla 1: un asiento que sobrevive a un cambio revertido es peor que
    // no tener libro.
    const { variantId } = await createVariant({ total: 10 });

    await expect(
      inTransaction(async (tx) => {
        await reserve(tx, { variantId, quantity: 4 });
        throw new Error("algo se rompió después de reservar");
      }),
    ).rejects.toThrow("algo se rompió después de reservar");

    expect(await counters(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 0,
    });
    expect(await stockMovements(variantId)).toHaveLength(0);
  });

  test("varias operaciones en una transacción dejan el libro en orden", async () => {
    const { variantId } = await createVariant({ total: 10 });

    await inTransaction(async (tx) => {
      await reserve(tx, { variantId, quantity: 5 });
      await release(tx, { variantId, quantity: 2 });
      await sell(tx, { variantId, quantity: 3 });
      await restock(tx, { variantId, quantity: 1 });
    });

    expect(await counters(variantId)).toEqual({
      stockTotal: 8,
      reservedStock: 0,
    });

    const ledger = await stockMovements(variantId);
    expect(ledger.map((m) => [m.type, m.quantity])).toEqual([
      ["reserva", 5],
      ["liberacion", -2],
      ["venta", -3],
      ["devolucion", 1],
    ]);

    // El último asiento tiene que ser el estado actual: así se detecta un
    // cambio hecho SIN asentar.
    expect(ledger.at(-1)).toMatchObject({ stockAfter: 8, reservedAfter: 0 });
  });
});
