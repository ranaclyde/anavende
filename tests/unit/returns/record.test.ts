import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test } from "vitest";

import { db } from "@/db";
import { finalizeOrder } from "@/modules/orders/statuses";
import { markReturnVoided, insertReturn } from "@/modules/returns/record";
import {
  counters,
  cleanCatalog,
  stockMovements,
  createVariant,
} from "@/tests/support/catalog";
import {
  cleanOrders,
  readOrderRows,
  createActiveOrder,
  createSingleItemOrder,
} from "@/tests/support/orders";

/** Devoluciones con y sin reposición. RF-25 · §5.7, §8.1. */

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
 * Una orden ya finalizada: es la única sobre la que se devuelve.
 * Con `total: 10` y `quantity: 4`, la venta deja el stock en 6.
 *
 * El libro mayor tiene UN solo asiento previo, el de la venta: el andamiaje
 * escribe la reserva directo, sin pasar por `reserve()`.
 */
async function createSoldOrder(quantity = 4) {
  const { orderId, variantId } = await createSingleItemOrder({
    total: 10,
    quantity,
  });
  await inTransaction((tx) => finalizeOrder(tx, { orderId }));
  const [row] = await readOrderRows(orderId);
  return { orderId, variantId, orderItemId: row.id };
}

async function readReturnStatus(returnId: string) {
  const [row] = await db.execute<{
    status: string;
    voidReason: string | null;
    voidedAt: string | null;
  }>(sql`
    SELECT status, void_reason AS "voidReason", voided_at AS "voidedAt"
      FROM returns WHERE id = ${returnId}`);
  return row;
}

describe("con reposición", () => {
  test("suma al stock total y lo asienta como devolución", async () => {
    const { orderId, orderItemId, variantId } = await createSoldOrder(4);

    await inTransaction((tx) =>
      insertReturn(tx, {
        orderId,
        reason: "No le gustó el color",
        items: [{ orderItemId, quantity: 3, restocks: true }],
      }),
    );

    // 10 − 4 vendidas = 6, y vuelven 3.
    expect(await counters(variantId)).toEqual({
      stockTotal: 9,
      reservedStock: 0,
    });

    const ledger = await stockMovements(variantId);
    expect(ledger.map((m) => [m.type, m.quantity])).toEqual([
      ["venta", -4],
      ["devolucion", 3],
    ]);
    expect(ledger.at(-1)?.returnId).not.toBeNull();
  });
});

describe("sin reposición", () => {
  test("no toca el stock, pero la devolución queda registrada", async () => {
    const { orderId, orderItemId, variantId } = await createSoldOrder(4);

    const { returnId } = await inTransaction((tx) =>
      insertReturn(tx, {
        orderId,
        reason: "Vino fallado",
        items: [{ orderItemId, quantity: 2, restocks: false }],
      }),
    );

    // El producto volvió roto: no hay nada que vender.
    expect(await counters(variantId)).toEqual({
      stockTotal: 6,
      reservedStock: 0,
    });
    expect(await stockMovements(variantId)).toHaveLength(1); // sólo la venta

    // Pero existe: los reportes de RF-28 la descuentan de las ventas netas.
    expect((await readReturnStatus(returnId)).status).toBe("registrada");
  });

  test("una devolución mixta repone sólo lo que está en condiciones", async () => {
    const a = await createVariant({ total: 10, reserved: 3 });
    const b = await createVariant({ total: 10, reserved: 3 });
    const { orderId } = await createActiveOrder([
      { variantId: a.variantId, quantity: 3 },
      { variantId: b.variantId, quantity: 3 },
    ]);
    await inTransaction((tx) => finalizeOrder(tx, { orderId }));
    const rows = await readOrderRows(orderId);

    await inTransaction((tx) =>
      insertReturn(tx, {
        orderId,
        reason: "Devolución parcial",
        items: [
          { orderItemId: rows[0].id, quantity: 2, restocks: true },
          { orderItemId: rows[1].id, quantity: 2, restocks: false },
        ],
      }),
    );

    expect((await counters(a.variantId)).stockTotal).toBe(9); // 7 + 2
    expect((await counters(b.variantId)).stockTotal).toBe(7); // sigue en 7
  });
});

describe("no más de lo vendido (RF-25)", () => {
  test("devolver más de lo vendido se rechaza y no deja nada", async () => {
    const { orderId, orderItemId, variantId } = await createSoldOrder(4);

    const failure = (await inTransaction((tx) =>
      insertReturn(tx, {
        orderId,
        reason: "Se arrepintió",
        items: [{ orderItemId, quantity: 5, restocks: true }],
      }),
    ).catch((e: unknown) => e)) as { code: string; message: string };

    expect(failure.code).toBe("RETURN_EXCEEDS_SOLD");
    expect(failure.message).toContain("se vendieron 4");

    expect(await counters(variantId)).toEqual({
      stockTotal: 6,
      reservedStock: 0,
    });
    const [{ n }] = await db.execute<{ n: number }>(sql`
      SELECT count(*)::int AS n FROM returns WHERE order_id = ${orderId}`);
    expect(n).toBe(0);
  });

  test("tampoco de a poco: lo ya devuelto cuenta", async () => {
    const { orderId, orderItemId, variantId } = await createSoldOrder(4);

    await inTransaction((tx) =>
      insertReturn(tx, {
        orderId,
        reason: "Primera tanda",
        items: [{ orderItemId, quantity: 3, restocks: true }],
      }),
    );

    const failure = (await inTransaction((tx) =>
      insertReturn(tx, {
        orderId,
        reason: "Segunda tanda",
        items: [{ orderItemId, quantity: 2, restocks: true }],
      }),
    ).catch((e: unknown) => e)) as { code: string; message: string };

    expect(failure.code).toBe("RETURN_EXCEEDS_SOLD");
    expect(failure.message).toContain("quedan 1");
    expect((await counters(variantId)).stockTotal).toBe(9);
  });

  test("devolver justo lo que falta sí entra", async () => {
    const { orderId, orderItemId, variantId } = await createSoldOrder(4);

    await inTransaction((tx) =>
      insertReturn(tx, {
        orderId,
        reason: "Primera",
        items: [{ orderItemId, quantity: 3, restocks: true }],
      }),
    );
    await inTransaction((tx) =>
      insertReturn(tx, {
        orderId,
        reason: "Segunda",
        items: [{ orderItemId, quantity: 1, restocks: true }],
      }),
    );

    // Volvió todo lo vendido: el stock quedó como antes de la venta.
    expect((await counters(variantId)).stockTotal).toBe(10);
  });

  test("dos renglones para el mismo producto se rechazan", async () => {
    // Se validarían por separado contra el mismo tope y pasarían los dos.
    const { orderId, orderItemId } = await createSoldOrder(4);

    await expect(
      inTransaction((tx) =>
        insertReturn(tx, {
          orderId,
          reason: "Truco",
          items: [
            { orderItemId, quantity: 3, restocks: true },
            { orderItemId, quantity: 3, restocks: true },
          ],
        }),
      ),
    ).rejects.toMatchObject({ code: "VALIDATION" });
  });

  test("un renglón de otra orden es NOT_FOUND", async () => {
    const ownOrder = await createSoldOrder(2);
    const foreignOrder = await createSoldOrder(2);

    await expect(
      inTransaction((tx) =>
        insertReturn(tx, {
          orderId: ownOrder.orderId,
          reason: "Contra la orden equivocada",
          items: [
            {
              orderItemId: foreignOrder.orderItemId,
              quantity: 1,
              restocks: true,
            },
          ],
        }),
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("sólo contra órdenes finalizadas", () => {
  test("una orden activa no admite devoluciones", async () => {
    const { orderId } = await createSingleItemOrder({ total: 10, quantity: 2 });
    const [row] = await readOrderRows(orderId);

    // Lo que todavía no se entregó se edita o se cancela, no se devuelve.
    await expect(
      inTransaction((tx) =>
        insertReturn(tx, {
          orderId,
          reason: "Todavía no la recibió",
          items: [{ orderItemId: row.id, quantity: 1, restocks: true }],
        }),
      ),
    ).rejects.toMatchObject({ code: "INVALID_ORDER_STATE" });
  });
});

describe("anular (RF-25)", () => {
  test("revierte lo repuesto y deja el motivo", async () => {
    const { orderId, orderItemId, variantId } = await createSoldOrder(4);

    const { returnId } = await inTransaction((tx) =>
      insertReturn(tx, {
        orderId,
        reason: "Cargada mal",
        items: [{ orderItemId, quantity: 3, restocks: true }],
      }),
    );
    expect((await counters(variantId)).stockTotal).toBe(9);

    await inTransaction((tx) =>
      markReturnVoided(tx, {
        returnId,
        voidReason: "Era otra orden",
      }),
    );

    const returnRow = await readReturnStatus(returnId);
    expect(returnRow.status).toBe("anulada");
    expect(returnRow.voidReason).toBe("Era otra orden");
    expect(returnRow.voidedAt).not.toBeNull();

    // Mismo tipo de asiento con el signo dado vuelta.
    expect((await counters(variantId)).stockTotal).toBe(6);
    expect(await stockMovements(variantId)).toMatchObject([
      { type: "venta" },
      { type: "devolucion", quantity: 3 },
      { type: "devolucion", quantity: -3, stockAfter: 6 },
    ]);
  });

  test("anular una sin reposición no toca el stock", async () => {
    const { orderId, orderItemId, variantId } = await createSoldOrder(4);

    const { returnId } = await inTransaction((tx) =>
      insertReturn(tx, {
        orderId,
        reason: "Fallada",
        items: [{ orderItemId, quantity: 2, restocks: false }],
      }),
    );

    await inTransaction((tx) =>
      markReturnVoided(tx, { returnId, voidReason: "No era fallada" }),
    );

    // Nunca entró al stock: no hay nada que sacar.
    expect((await counters(variantId)).stockTotal).toBe(6);
    expect(await stockMovements(variantId)).toHaveLength(1);
  });

  test("lo anulado libera el cupo y se puede volver a cargar", async () => {
    // Es lo que RF-25 quiere al decir «se anula y se vuelve a cargar».
    const { orderId, orderItemId, variantId } = await createSoldOrder(4);

    const { returnId } = await inTransaction((tx) =>
      insertReturn(tx, {
        orderId,
        reason: "Cargada con la cantidad equivocada",
        items: [{ orderItemId, quantity: 4, restocks: true }],
      }),
    );
    await inTransaction((tx) =>
      markReturnVoided(tx, { returnId, voidReason: "Eran 2, no 4" }),
    );

    await inTransaction((tx) =>
      insertReturn(tx, {
        orderId,
        reason: "Ahora sí",
        items: [{ orderItemId, quantity: 2, restocks: true }],
      }),
    );

    expect((await counters(variantId)).stockTotal).toBe(8);
  });

  test("anular dos veces: la segunda no revierte de nuevo", async () => {
    const { orderId, orderItemId, variantId } = await createSoldOrder(4);

    const { returnId } = await inTransaction((tx) =>
      insertReturn(tx, {
        orderId,
        reason: "Cargada mal",
        items: [{ orderItemId, quantity: 3, restocks: true }],
      }),
    );
    await inTransaction((tx) =>
      markReturnVoided(tx, { returnId, voidReason: "Primera anulación" }),
    );

    await expect(
      inTransaction((tx) =>
        markReturnVoided(tx, { returnId, voidReason: "Otra vez" }),
      ),
    ).rejects.toMatchObject({ code: "INVALID_ORDER_STATE" });

    // Y sobre todo: no se descontó dos veces.
    expect((await counters(variantId)).stockTotal).toBe(6);
  });

  test("no se puede anular si eso dejaría el stock bajo lo reservado", async () => {
    const { orderId, orderItemId, variantId } = await createSoldOrder(4);

    const { returnId } = await inTransaction((tx) =>
      insertReturn(tx, {
        orderId,
        reason: "Devolución",
        items: [{ orderItemId, quantity: 4, restocks: true }],
      }),
    );
    // Vuelve a 10, y alguien reserva 9 de esas unidades.
    await db.execute(sql`
      UPDATE product_variants SET reserved_stock = 9 WHERE id = ${variantId}`);

    await expect(
      inTransaction((tx) =>
        markReturnVoided(tx, { returnId, voidReason: "Me arrepentí" }),
      ),
    ).rejects.toMatchObject({ code: "INSUFFICIENT_STOCK" });

    expect(await counters(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 9,
    });
    expect((await readReturnStatus(returnId)).status).toBe("registrada");
  });
});
