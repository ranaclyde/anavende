import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test, vi } from "vitest";

import { db } from "@/db";
import { newActionKey } from "@/lib/action-key";
import { TIME_ZONE } from "@/lib/dates";
import {
  counters,
  cleanCatalog,
  stockMovements,
  createVariant,
} from "@/tests/support/catalog";
import { cleanCustomers, createCustomer } from "@/tests/support/customers";
import {
  cleanOrders,
  readOrderRows,
  createActiveOrder,
} from "@/tests/support/orders";

/**
 * Devoluciones en el panel (RF-25). El dominio se prueba en
 * `record.test.ts`; acá, el envoltorio (permisos, número de la URL, motivo
 * obligatorio) y las lecturas de la pantalla.
 */

const session = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@/lib/session", () => ({
  getSession: async () => session.current,
  // Sin sesión es sin cuenta: lo de una cuenta sin perfil lo prueba
  // `tests/unit/security/action-without-profile.test.ts`.
  getIdentity: async () => null,
}));
vi.mock("@sentry/nextjs", () => ({ captureException: () => undefined }));

/** `refresh()` lanza fuera de una Server Action de verdad. */
vi.mock("next/cache", () => ({ refresh: () => undefined }));

const { voidReturn, recordReturn } = await import("@/modules/returns/actions");
const { orderReturns, returnedByItem, listReturns } =
  await import("@/modules/returns/queries");
const { EMPTY_FILTERS } = await import("@/modules/returns/filters");
const { finalizeOrder } = await import("@/modules/orders/statuses");

function asSession(userId: string, role: "admin" | "customer") {
  session.current = {
    identity: { userId, email: "ana@ejemplo.test", emailVerified: true },
    role,
    profile: {
      id: userId,
      email: "ana@ejemplo.test",
      isBanned: false,
      banReason: null,
      closureRequestedAt: null,
    },
  };
}

/** Las claves no cuelgan de una orden: se borran a mano. */
const keys: string[] = [];
function key(): string {
  const k = newActionKey();
  keys.push(k);
  return k;
}

afterEach(async () => {
  session.current = null;
  for (const k of keys.splice(0)) {
    await db.execute(sql`DELETE FROM action_keys WHERE key = ${k}`);
  }
  await cleanOrders();
  await cleanCustomers();
  await cleanCatalog();
});

/** El número de la orden, que es lo que viaja en la URL del panel. */
async function orderNumberOf(orderId: string): Promise<number> {
  const [row] = await db.execute<{ orderNumber: number }>(sql`
    SELECT order_number AS "orderNumber" FROM orders WHERE id = ${orderId}`);
  return row.orderNumber;
}

type TestOrder = {
  orderId: string;
  orderNumber: number;
  items: { orderItemId: string; variantId: string }[];
};

/**
 * Una orden **finalizada** con uno o más renglones: es la única sobre la que
 * se devuelve. Cada renglón nace con `total` en stock y `quantity` vendidas,
 * así que después de la venta quedan `total − quantity`.
 */
async function createSoldOrder(
  lines: readonly { total: number; quantity: number }[] = [
    { total: 10, quantity: 4 },
  ],
): Promise<TestOrder> {
  const variants = await Promise.all(
    lines.map((r) => createVariant({ total: r.total, reserved: r.quantity })),
  );

  const { orderId } = await createActiveOrder(
    variants.map((v, i) => ({
      variantId: v.variantId,
      quantity: lines[i].quantity,
    })),
  );
  await db.transaction((tx) => finalizeOrder(tx, { orderId }));

  const rows = await readOrderRows(orderId);
  return {
    orderId,
    orderNumber: await orderNumberOf(orderId),
    // Por `variantId`, porque `readOrderRows` ordena por fecha de alta y
    // acá hace falta saber cuál es cuál.
    items: variants.map((v) => ({
      variantId: v.variantId,
      orderItemId: rows.find((f) => f.variantId === v.variantId)!.id,
    })),
  };
}

describe("quién puede devolver", () => {
  test("sin sesión no se registra ninguna devolución", async () => {
    const order = await createSoldOrder();

    expect(
      await recordReturn({
        idempotencyKey: key(),
        orderNumber: order.orderNumber,
        reason: "Se arrepintió",
        items: [
          { itemId: order.items[0].orderItemId, quantity: 1, restocks: true },
        ],
      }),
    ).toMatchObject({ ok: false, code: "FORBIDDEN" });

    // El rechazo es antes de tocar nada: 10 − 4 vendidas siguen siendo 6.
    expect(await counters(order.items[0].variantId)).toEqual({
      stockTotal: 6,
      reservedStock: 0,
    });
  });

  test("el comprador no registra devoluciones, ni de su propia orden", async () => {
    const customer = await createCustomer();
    const order = await createSoldOrder();

    asSession(customer.userId, "customer");

    // FA-15: las registra la administradora; el comprador solo cancela (RF-23).
    expect(
      await recordReturn({
        idempotencyKey: key(),
        orderNumber: order.orderNumber,
        reason: "Se arrepintió",
        items: [
          { itemId: order.items[0].orderItemId, quantity: 1, restocks: true },
        ],
      }),
    ).toMatchObject({ ok: false, code: "FORBIDDEN" });
  });

  test("un número de orden que no existe no encuentra nada", async () => {
    const ana = await createCustomer();
    asSession(ana.userId, "admin");

    expect(
      await recordReturn({
        idempotencyKey: key(),
        orderNumber: 999_999_999,
        reason: "Se arrepintió",
        items: [
          {
            itemId: "00000000-0000-0000-0000-000000000000",
            quantity: 1,
            restocks: true,
          },
        ],
      }),
    ).toMatchObject({ ok: false, code: "NOT_FOUND" });
  });
});

describe("registrar (RF-25)", () => {
  test("con reposición suma al stock y deja quién fue", async () => {
    const ana = await createCustomer();
    const order = await createSoldOrder();

    asSession(ana.userId, "admin");
    const r = await recordReturn({
      idempotencyKey: key(),
      orderNumber: order.orderNumber,
      reason: "Le quedaba chico",
      items: [
        { itemId: order.items[0].orderItemId, quantity: 3, restocks: true },
      ],
    });

    expect(r.ok).toBe(true);

    // 10 − 4 vendidas = 6, y vuelven 3.
    expect(await counters(order.items[0].variantId)).toEqual({
      stockTotal: 9,
      reservedStock: 0,
    });

    const [returnRow] = await orderReturns(order.orderNumber);
    expect(returnRow).toMatchObject({
      status: "registrada",
      reason: "Le quedaba chico",
      units: 3,
      // 3 unidades al precio del renglón (`createActiveOrder` vende a 1000).
      amount: "3000.00",
    });
    // RF-25 pide saber quién la registró: es el perfil de la sesión.
    expect(returnRow.author).not.toBeNull();
    expect(returnRow.items).toEqual([
      expect.objectContaining({ quantity: 3, restocks: true, reason: null }),
    ]);
  });

  test("sin reposición no toca el stock y guarda el motivo del renglón", async () => {
    const ana = await createCustomer();
    const order = await createSoldOrder();

    asSession(ana.userId, "admin");
    await recordReturn({
      idempotencyKey: key(),
      orderNumber: order.orderNumber,
      reason: "Vino fallado",
      items: [
        {
          itemId: order.items[0].orderItemId,
          quantity: 2,
          restocks: false,
          reason: "Llegó con la pantalla rota",
        },
      ],
    });

    // El producto volvió roto: no hay nada que vender (§8.1).
    expect(await counters(order.items[0].variantId)).toEqual({
      stockTotal: 6,
      reservedStock: 0,
    });
    expect(await stockMovements(order.items[0].variantId)).toHaveLength(1);

    const [returnRow] = await orderReturns(order.orderNumber);
    expect(returnRow.items[0]).toMatchObject({
      restocks: false,
      reason: "Llegó con la pantalla rota",
    });
  });

  test("lo que repone no guarda motivo de renglón, aunque venga uno", async () => {
    const ana = await createCustomer();
    const order = await createSoldOrder();

    asSession(ana.userId, "admin");
    // La pantalla esconde el campo, pero el texto pudo quedar escrito de antes.
    await recordReturn({
      idempotencyKey: key(),
      orderNumber: order.orderNumber,
      reason: "Se arrepintió",
      items: [
        {
          itemId: order.items[0].orderItemId,
          quantity: 1,
          restocks: true,
          reason: "Llegó con la pantalla rota",
        },
      ],
    });

    const [returnRow] = await orderReturns(order.orderNumber);
    expect(returnRow.items[0]).toMatchObject({ restocks: true, reason: null });
  });

  test("una devolución mezcla renglones que reponen y renglones que no", async () => {
    const ana = await createCustomer();
    const order = await createSoldOrder([
      { total: 10, quantity: 4 },
      { total: 5, quantity: 2 },
    ]);

    asSession(ana.userId, "admin");
    await recordReturn({
      idempotencyKey: key(),
      orderNumber: order.orderNumber,
      reason: "Devolvió las dos cosas",
      items: [
        { itemId: order.items[0].orderItemId, quantity: 2, restocks: true },
        { itemId: order.items[1].orderItemId, quantity: 1, restocks: false },
      ],
    });

    // El primero vuelve a la góndola; el segundo se descarta.
    expect(await counters(order.items[0].variantId)).toEqual({
      stockTotal: 8,
      reservedStock: 0,
    });
    expect(await counters(order.items[1].variantId)).toEqual({
      stockTotal: 3,
      reservedStock: 0,
    });
  });

  test("el motivo general es obligatorio", async () => {
    const ana = await createCustomer();
    const order = await createSoldOrder();

    asSession(ana.userId, "admin");
    // Sin el esquema, el NOT NULL de `returns.reason` daría un error genérico.
    const r = await recordReturn({
      idempotencyKey: key(),
      orderNumber: order.orderNumber,
      reason: "   ",
      items: [
        { itemId: order.items[0].orderItemId, quantity: 1, restocks: true },
      ],
    });

    expect(r).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(await orderReturns(order.orderNumber)).toHaveLength(0);
  });

  test("sin ningún renglón elegido no hay devolución", async () => {
    const ana = await createCustomer();
    const order = await createSoldOrder();

    asSession(ana.userId, "admin");
    expect(
      await recordReturn({
        idempotencyKey: key(),
        orderNumber: order.orderNumber,
        reason: "Se arrepintió",
        items: [],
      }),
    ).toMatchObject({ ok: false, code: "VALIDATION" });
  });

  test("sobre una orden activa no se devuelve: se edita o se cancela", async () => {
    const ana = await createCustomer();
    const { variantId } = await createVariant({ total: 10, reserved: 4 });
    const { orderId } = await createActiveOrder([{ variantId, quantity: 4 }]);
    const [row] = await readOrderRows(orderId);

    asSession(ana.userId, "admin");
    expect(
      await recordReturn({
        idempotencyKey: key(),
        orderNumber: await orderNumberOf(orderId),
        reason: "Se arrepintió",
        items: [{ itemId: row.id, quantity: 1, restocks: true }],
      }),
    ).toMatchObject({ ok: false, code: "INVALID_ORDER_STATE" });
  });

  test("no se devuelve más de lo vendido, y no queda nada a medias", async () => {
    const ana = await createCustomer();
    const order = await createSoldOrder([{ total: 10, quantity: 4 }]);

    asSession(ana.userId, "admin");
    const r = await recordReturn({
      idempotencyKey: key(),
      orderNumber: order.orderNumber,
      reason: "Devolvió de más",
      items: [
        { itemId: order.items[0].orderItemId, quantity: 5, restocks: true },
      ],
    });

    expect(r).toMatchObject({ ok: false, code: "RETURN_EXCEEDS_SOLD" });
    // El mensaje dice cuántas se vendieron, que es lo que la pantalla muestra.
    expect(r).toMatchObject({ message: expect.stringContaining("4") });
    expect(await counters(order.items[0].variantId)).toEqual({
      stockTotal: 6,
      reservedStock: 0,
    });
    expect(await orderReturns(order.orderNumber)).toHaveLength(0);
  });

  test("dos devoluciones parciales suman contra el mismo tope", async () => {
    const ana = await createCustomer();
    const order = await createSoldOrder([{ total: 10, quantity: 4 }]);

    asSession(ana.userId, "admin");
    const returnUnits = (quantity: number) =>
      recordReturn({
        idempotencyKey: key(),
        orderNumber: order.orderNumber,
        reason: "De a poco",
        items: [
          {
            itemId: order.items[0].orderItemId,
            quantity,
            restocks: true,
          },
        ],
      });

    expect(await returnUnits(3)).toMatchObject({ ok: true });
    // Quedaba una: pedir dos se pasa del tope.
    expect(await returnUnits(2)).toMatchObject({
      ok: false,
      code: "RETURN_EXCEEDS_SOLD",
    });
    expect(await returnUnits(1)).toMatchObject({ ok: true });
  });
});

describe("el reintento no registra dos veces (TS §8.5)", () => {
  test("la misma clave dos veces registra una sola devolución", async () => {
    const ana = await createCustomer();
    const order = await createSoldOrder();
    const sent = {
      idempotencyKey: key(),
      orderNumber: order.orderNumber,
      reason: "Le quedaba chico",
      items: [
        { itemId: order.items[0].orderItemId, quantity: 1, restocks: true },
      ],
    };

    asSession(ana.userId, "admin");
    const first = await recordReturn(sent);
    expect(first.ok).toBe(true);
    expect(await recordReturn(sent)).toEqual({
      ok: true,
      data: { returnId: null },
    });

    expect(await orderReturns(order.orderNumber)).toHaveLength(1);
    // 10 − 4 vendidas = 6, y vuelve 1 sola vez.
    expect(await counters(order.items[0].variantId)).toMatchObject({
      stockTotal: 7,
    });
  });

  test("si el primer intento falló, el reintento con la misma clave registra", async () => {
    const ana = await createCustomer();
    const order = await createSoldOrder();
    const idempotencyKey = key();
    const line = (quantity: number) => ({
      idempotencyKey,
      orderNumber: order.orderNumber,
      reason: "Le quedaba chico",
      items: [{ itemId: order.items[0].orderItemId, quantity, restocks: true }],
    });

    asSession(ana.userId, "admin");
    expect(await recordReturn(line(9))).toMatchObject({
      ok: false,
      code: "RETURN_EXCEEDS_SOLD",
    });
    expect((await recordReturn(line(2))).ok).toBe(true);
    expect(await orderReturns(order.orderNumber)).toHaveLength(1);
  });
});

describe("anular (RF-25)", () => {
  test("revierte lo repuesto, guarda el motivo y libera el cupo", async () => {
    const ana = await createCustomer();
    const order = await createSoldOrder([{ total: 10, quantity: 4 }]);

    asSession(ana.userId, "admin");
    await recordReturn({
      idempotencyKey: key(),
      orderNumber: order.orderNumber,
      reason: "Me confundí de producto",
      items: [
        { itemId: order.items[0].orderItemId, quantity: 4, restocks: true },
      ],
    });
    const [returnRow] = await orderReturns(order.orderNumber);

    const r = await voidReturn({
      returnId: returnRow.id,
      reason: "Era de otra orden",
    });
    expect(r).toMatchObject({ ok: true });

    // Vuelve a 6: la reposición sale del stock.
    expect(await counters(order.items[0].variantId)).toEqual({
      stockTotal: 6,
      reservedStock: 0,
    });

    const [voided] = await orderReturns(order.orderNumber);
    expect(voided).toMatchObject({
      status: "anulada",
      voidReason: "Era de otra orden",
    });
    expect(voided.voidedAt).not.toBeNull();

    // El cupo quedó libre: RF-25, «se anula y se vuelve a cargar».
    expect(
      await recordReturn({
        idempotencyKey: key(),
        orderNumber: order.orderNumber,
        reason: "Ahora sí",
        items: [
          { itemId: order.items[0].orderItemId, quantity: 4, restocks: true },
        ],
      }),
    ).toMatchObject({ ok: true });
  });

  test("una anulada no se vuelve a anular", async () => {
    const ana = await createCustomer();
    const order = await createSoldOrder();

    asSession(ana.userId, "admin");
    await recordReturn({
      idempotencyKey: key(),
      orderNumber: order.orderNumber,
      reason: "Se arrepintió",
      items: [
        { itemId: order.items[0].orderItemId, quantity: 1, restocks: true },
      ],
    });
    const [returnRow] = await orderReturns(order.orderNumber);

    expect(
      await voidReturn({ returnId: returnRow.id, reason: "Error" }),
    ).toMatchObject({ ok: true });

    // Dos pestañas abiertas, o dos clics: el stock no sale dos veces.
    expect(
      await voidReturn({ returnId: returnRow.id, reason: "Error" }),
    ).toMatchObject({ ok: false, code: "INVALID_ORDER_STATE" });

    expect(await counters(order.items[0].variantId)).toEqual({
      stockTotal: 6,
      reservedStock: 0,
    });
  });

  test("el motivo de la anulación es obligatorio, y sin sesión no se anula", async () => {
    const ana = await createCustomer();
    const order = await createSoldOrder();

    asSession(ana.userId, "admin");
    await recordReturn({
      idempotencyKey: key(),
      orderNumber: order.orderNumber,
      reason: "Se arrepintió",
      items: [
        { itemId: order.items[0].orderItemId, quantity: 1, restocks: true },
      ],
    });
    const [returnRow] = await orderReturns(order.orderNumber);

    expect(
      await voidReturn({ returnId: returnRow.id, reason: "  " }),
    ).toMatchObject({ ok: false, code: "VALIDATION" });

    session.current = null;
    expect(
      await voidReturn({ returnId: returnRow.id, reason: "Error" }),
    ).toMatchObject({ ok: false, code: "FORBIDDEN" });

    // Sigue registrada: ninguno de los dos rechazos la tocó.
    expect((await orderReturns(order.orderNumber))[0].status).toBe(
      "registrada",
    );
  });
});

describe("lo que la pantalla lee", () => {
  test("lo ya devuelto por renglón no cuenta las anuladas", async () => {
    const ana = await createCustomer();
    const order = await createSoldOrder([{ total: 10, quantity: 4 }]);
    const itemId = order.items[0].orderItemId;

    asSession(ana.userId, "admin");
    await recordReturn({
      idempotencyKey: key(),
      orderNumber: order.orderNumber,
      reason: "Una",
      items: [{ itemId, quantity: 1, restocks: true }],
    });
    await recordReturn({
      idempotencyKey: key(),
      orderNumber: order.orderNumber,
      reason: "Otra",
      items: [{ itemId, quantity: 2, restocks: true }],
    });

    const returns = await orderReturns(order.orderNumber);
    expect(returnedByItem(returns).get(itemId)).toBe(3);

    // Mismo criterio que el dominio: solo cuenta `status = 'registrada'`.
    const twoUnitReturn = returns.find((d) => d.units === 2)!;
    await voidReturn({ returnId: twoUnitReturn.id, reason: "Error" });

    expect(
      returnedByItem(await orderReturns(order.orderNumber)).get(itemId),
    ).toBe(1);
  });

  test("el listado filtra por reposición y por estado", async () => {
    const ana = await createCustomer();
    const order = await createSoldOrder([
      { total: 10, quantity: 4 },
      { total: 5, quantity: 2 },
    ]);

    asSession(ana.userId, "admin");
    await recordReturn({
      idempotencyKey: key(),
      orderNumber: order.orderNumber,
      reason: "Vuelve al stock",
      items: [
        { itemId: order.items[0].orderItemId, quantity: 1, restocks: true },
      ],
    });
    await recordReturn({
      idempotencyKey: key(),
      orderNumber: order.orderNumber,
      reason: "Rota",
      items: [
        { itemId: order.items[1].orderItemId, quantity: 1, restocks: false },
      ],
    });

    // Solo las de esta orden: la base de pruebas arrastra devoluciones de
    // corridas anteriores.
    const ofThisOrder = async (filters: Partial<typeof EMPTY_FILTERS> = {}) =>
      (await listReturns({ ...EMPTY_FILTERS, ...filters })).returns
        .filter((d) => d.orderNumber === order.orderNumber)
        .map((d) => d.reason);

    const all = await listReturns(EMPTY_FILTERS);
    const ours = all.returns.filter((d) => d.orderNumber === order.orderNumber);
    expect(ours).toHaveLength(2);
    // RF-25 pide la orden y el comprador en el listado.
    expect(ours[0]).toMatchObject({
      orderNumber: order.orderNumber,
      customerName: "Cliente de prueba",
    });

    expect(await ofThisOrder({ restock: "con" })).toEqual(["Vuelve al stock"]);
    expect(await ofThisOrder({ restock: "sin" })).toEqual(["Rota"]);

    const restockingReturn = ours.find((d) => d.reason === "Vuelve al stock")!;
    await voidReturn({ returnId: restockingReturn.id, reason: "Error" });

    expect(await ofThisOrder({ status: "registradas" })).toEqual(["Rota"]);
    expect(await ofThisOrder({ status: "anuladas" })).toEqual([
      "Vuelve al stock",
    ]);
  });

  test("el rango de fechas deja afuera lo que no entra", async () => {
    const ana = await createCustomer();
    const order = await createSoldOrder();

    asSession(ana.userId, "admin");
    await recordReturn({
      idempotencyKey: key(),
      orderNumber: order.orderNumber,
      reason: "De hoy",
      items: [
        { itemId: order.items[0].orderItemId, quantity: 1, restocks: true },
      ],
    });

    // El día va en la zona de la tienda, no en UTC: el filtro usa `AT TIME
    // ZONE`, y con `toISOString()` de 21 a 24 sería el día siguiente.
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: TIME_ZONE,
    }).format(new Date());
    const inRange = async (from: string, to: string) =>
      (await listReturns({ ...EMPTY_FILTERS, from, to })).returns.filter(
        (d) => d.orderNumber === order.orderNumber,
      );

    // El día de `hasta` entra entero: sin eso, una devolución de las 22:00 se
    // perdería en su propio día.
    expect(await inRange(today, today)).toHaveLength(1);
    expect(await inRange("2020-01-01", "2020-01-31")).toHaveLength(0);
  });
});
