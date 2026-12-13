import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test, vi } from "vitest";

import { db } from "@/db";
import { newActionKey } from "@/lib/action-key";
import { counters, cleanCatalog, createVariant } from "@/tests/support/catalog";
import {
  addToCart,
  cleanCustomers,
  createCustomer,
  type Customer,
} from "@/tests/support/customers";
import { statusHistory, cleanOrders } from "@/tests/support/orders";

/**
 * Editar una orden activa desde el panel (RF-22 · TS §8.1). La lógica de
 * quitar y reducir se prueba en `edit.test.ts`; acá, el envoltorio: permisos,
 * número de la URL y la confirmación de «quitar el último». Sesión simulada,
 * base de verdad.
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

const {
  addOrderItem,
  increaseItemQuantity,
  removeOrderItem,
  decreaseItemQuantity,
} = await import("@/modules/orders/actions-admin");
const { createOrderFromCart } = await import("@/modules/orders/create");
const { finalizeOrder } = await import("@/modules/orders/statuses");
const { readAdminOrder } = await import("@/modules/orders/queries-admin");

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

/**
 * Una orden con los renglones que se pidan, cada uno sobre su propia variante.
 * Devuelve el número —que es lo que viaja en la URL— y los ids de renglón.
 */
async function createOrderFor(
  customer: Customer,
  lines: { stock: number; quantity: number }[],
): Promise<{
  orderNumber: number;
  orderId: string;
  variants: string[];
  items: string[];
}> {
  const variants: string[] = [];
  const expected = [];

  for (const r of lines) {
    const { variantId } = await createVariant({ total: r.stock });
    variants.push(variantId);
    await addToCart(customer.cartId, variantId, r.quantity);
    expected.push({ variantId, unitPrice: "1000.00", quantity: r.quantity });
  }

  const { orderId, orderNumber } = await createOrderFromCart({
    userId: customer.userId,
    idempotencyKey: randomUUID(),
    delivery: { kind: "retiro" },
    customerName: "Rosa Pereyra",
    customerEmail: "rosa@ejemplo.test",
    customerPhone: "+5492920111111",
    expected,
  });

  // Emparejados con su variante y no por orden: `created_at` es el instante
  // de la transacción, así que empatan y el desempate por UUID es azaroso.
  const rows = [
    ...(await db.execute<{ id: string; variantId: string }>(sql`
      SELECT id, variant_id AS "variantId"
        FROM order_items WHERE order_id = ${orderId}`)),
  ];
  const items = variants.map((v) => rows.find((f) => f.variantId === v)!.id);

  return { orderNumber, orderId, variants, items };
}

describe("quién puede editar", () => {
  test("sin sesión no se edita nada", async () => {
    const customer = await createCustomer();
    const order = await createOrderFor(customer, [{ stock: 10, quantity: 2 }]);

    const r = await removeOrderItem({
      orderNumber: order.orderNumber,
      itemId: order.items[0],
    });

    expect(r).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect(await counters(order.variants[0])).toMatchObject({
      reservedStock: 2,
    });
  });

  test("un comprador tampoco, aunque la orden sea suya", async () => {
    const customer = await createCustomer();
    const order = await createOrderFor(customer, [{ stock: 10, quantity: 2 }]);

    asSession(customer.userId, "customer");
    const r = await decreaseItemQuantity({
      orderNumber: order.orderNumber,
      itemId: order.items[0],
      quantity: 1,
    });

    // El comprador cancela la suya entera (RF-23) o nada.
    expect(r).toMatchObject({ ok: false, code: "FORBIDDEN" });
  });
});

describe("quitar un renglón (RF-22)", () => {
  test("libera la reserva, recalcula el total y queda quién lo hizo", async () => {
    const customer = await createCustomer();
    const ana = await createCustomer();
    const order = await createOrderFor(customer, [
      { stock: 10, quantity: 2 },
      { stock: 10, quantity: 3 },
    ]);

    asSession(ana.userId, "admin");
    const r = await removeOrderItem({
      orderNumber: order.orderNumber,
      itemId: order.items[0],
    });

    expect(r).toEqual({ ok: true, data: { orderCancelled: false } });
    expect(await counters(order.variants[0])).toEqual({
      stockTotal: 10,
      reservedStock: 0,
    });
    expect(await counters(order.variants[1])).toMatchObject({
      reservedStock: 3,
    });

    const after = (await readAdminOrder(order.orderNumber))!;
    expect(after.items).toHaveLength(1);
    expect(after.total).toBe("3000.00");

    // RF-22 pide que el cambio quede registrado, y el autor es lo que
    // distingue esto de un arrepentimiento del comprador (RF-23).
    const rows = await statusHistory(order.orderId);
    expect(rows.at(-1)).toMatchObject({
      fromStatus: "activa",
      toStatus: "activa",
      actorUserId: ana.userId,
    });
  });

  test("el número de la URL tiene que llevar a SU orden", async () => {
    const customer = await createCustomer();
    const ana = await createCustomer();
    const ownOrder = await createOrderFor(customer, [
      { stock: 10, quantity: 2 },
    ]);
    const foreignOrder = await createOrderFor(customer, [
      { stock: 10, quantity: 4 },
    ]);

    asSession(ana.userId, "admin");

    // Un renglón que existe, pero de otra orden. Sin el `order_id` en el
    // WHERE de `edit.ts`, esto editaría la otra orden.
    const r = await removeOrderItem({
      orderNumber: ownOrder.orderNumber,
      itemId: foreignOrder.items[0],
    });
    expect(r).toMatchObject({ ok: false, code: "NOT_FOUND" });
    expect(await counters(foreignOrder.variants[0])).toMatchObject({
      reservedStock: 4,
    });

    const fake = await removeOrderItem({
      orderNumber: 999_999_999,
      itemId: ownOrder.items[0],
    });
    expect(fake).toMatchObject({ ok: false, code: "NOT_FOUND" });
  });

  test("quitar el único pide confirmación, y confirmando cancela la orden", async () => {
    const customer = await createCustomer();
    const ana = await createCustomer();
    const order = await createOrderFor(customer, [{ stock: 10, quantity: 2 }]);

    asSession(ana.userId, "admin");

    // Sin la confirmación explícita de RF-22 no pasa nada, y se avisa por qué.
    const unconfirmed = await removeOrderItem({
      orderNumber: order.orderNumber,
      itemId: order.items[0],
    });
    expect(unconfirmed).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(unconfirmed).toMatchObject({
      details: { cancelsOrder: true },
    });
    expect(await counters(order.variants[0])).toMatchObject({
      reservedStock: 2,
    });

    const confirming = await removeOrderItem({
      orderNumber: order.orderNumber,
      itemId: order.items[0],
      cancelIfLast: true,
    });
    expect(confirming).toEqual({ ok: true, data: { orderCancelled: true } });

    const after = (await readAdminOrder(order.orderNumber))!;
    expect(after.status).toBe("cancelada");
    expect(after.items).toEqual([]);
    expect(after.total).toBe("0.00");
    // La reserva se soltó UNA vez, no dos: quitar el renglón y cancelar la
    // orden son dos pasos que podrían liberar lo mismo (`edit.ts`).
    expect(await counters(order.variants[0])).toEqual({
      stockTotal: 10,
      reservedStock: 0,
    });
  });
});

describe("bajar la cantidad (RF-22)", () => {
  test("libera sólo la diferencia", async () => {
    const customer = await createCustomer();
    const ana = await createCustomer();
    const order = await createOrderFor(customer, [{ stock: 10, quantity: 5 }]);

    asSession(ana.userId, "admin");
    const r = await decreaseItemQuantity({
      orderNumber: order.orderNumber,
      itemId: order.items[0],
      quantity: 2,
    });

    expect(r).toEqual({ ok: true, data: { quantity: 2 } });
    expect(await counters(order.variants[0])).toEqual({
      stockTotal: 10,
      reservedStock: 2,
    });

    const after = (await readAdminOrder(order.orderNumber))!;
    expect(after.items[0].quantity).toBe(2);
    expect(after.total).toBe("2000.00");
    expect(after.units).toBe(2);
  });

  test("subir la cantidad no se puede desde acá", async () => {
    const customer = await createCustomer();
    const ana = await createCustomer();
    const order = await createOrderFor(customer, [{ stock: 10, quantity: 2 }]);

    asSession(ana.userId, "admin");
    const r = await decreaseItemQuantity({
      orderNumber: order.orderNumber,
      itemId: order.items[0],
      quantity: 5,
    });

    // Agregar unidades habría que reservarlas, y puede no haber stock.
    expect(r).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(await counters(order.variants[0])).toMatchObject({
      reservedStock: 2,
    });
  });

  test("cero no es «bajar»: el esquema lo rechaza antes de llegar al dominio", async () => {
    const customer = await createCustomer();
    const ana = await createCustomer();
    const order = await createOrderFor(customer, [{ stock: 10, quantity: 2 }]);

    asSession(ana.userId, "admin");
    // Bajar a cero es quitar, y quitar puede cancelar: colarse por un cero
    // sería cancelar sin preguntar.
    const r = await decreaseItemQuantity({
      orderNumber: order.orderNumber,
      itemId: order.items[0],
      quantity: 0,
    });
    expect(r).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(await counters(order.variants[0])).toMatchObject({
      reservedStock: 2,
    });
  });
});

describe("sólo las activas", () => {
  test("una finalizada no se edita, y el stock ya vendido no se toca", async () => {
    const customer = await createCustomer();
    const ana = await createCustomer();
    const order = await createOrderFor(customer, [{ stock: 10, quantity: 3 }]);

    await db.transaction((tx) => finalizeOrder(tx, { orderId: order.orderId }));
    // Finalizar descontó el stock real y soltó la reserva (§8.1).
    expect(await counters(order.variants[0])).toEqual({
      stockTotal: 7,
      reservedStock: 0,
    });

    asSession(ana.userId, "admin");
    const remove = await removeOrderItem({
      orderNumber: order.orderNumber,
      itemId: order.items[0],
    });
    const decrease = await decreaseItemQuantity({
      orderNumber: order.orderNumber,
      itemId: order.items[0],
      quantity: 1,
    });

    expect(remove).toMatchObject({ ok: false, code: "INVALID_ORDER_STATE" });
    expect(decrease).toMatchObject({ ok: false, code: "INVALID_ORDER_STATE" });
    // Sin el `FOR UPDATE` de `edit.ts`, esto habría soltado una reserva que
    // la venta ya consumió y el libro dejaría de cuadrar.
    expect(await counters(order.variants[0])).toEqual({
      stockTotal: 7,
      reservedStock: 0,
    });
  });
});

describe("el impacto en el stock que ve la pantalla", () => {
  test("cada renglón trae el disponible de hoy, y sube al soltar la reserva", async () => {
    const customer = await createCustomer();
    const ana = await createCustomer();
    const order = await createOrderFor(customer, [{ stock: 10, quantity: 4 }]);

    // 10 en la caja menos 4 reservadas por esta misma orden.
    const before = (await readAdminOrder(order.orderNumber))!;
    expect(before.items[0].available).toBe(6);

    asSession(ana.userId, "admin");
    await decreaseItemQuantity({
      orderNumber: order.orderNumber,
      itemId: order.items[0],
      quantity: 1,
    });

    // Es el número que el diálogo promete antes de confirmar: 6 → 9.
    const after = (await readAdminOrder(order.orderNumber))!;
    expect(after.items[0].available).toBe(9);
  });

  test("una variante borrada deja el renglón sin disponible, no en cero", async () => {
    const customer = await createCustomer();
    const order = await createOrderFor(customer, [{ stock: 10, quantity: 2 }]);

    // §5.6: la variante se va y el snapshot sobrevive con `variant_id` NULL.
    await db.execute(sql`
      DELETE FROM product_variants WHERE id = ${order.variants[0]}`);

    const after = (await readAdminOrder(order.orderNumber))!;
    // Cero diría «no queda ninguna»; `null` dice «no hay contador que mover»,
    // que es lo que el diálogo tiene que explicar.
    expect(after.items[0].available).toBeNull();
    expect(after.items[0].name).toBeTruthy();
  });
});

describe("sumar desde el panel (RF-22, F7.2a)", () => {
  test("ni el anónimo ni el comprador suben nada", async () => {
    const customer = await createCustomer();
    const order = await createOrderFor(customer, [{ stock: 10, quantity: 2 }]);

    expect(
      await increaseItemQuantity({
        orderNumber: order.orderNumber,
        itemId: order.items[0],
        quantity: 5,
      }),
    ).toMatchObject({ ok: false, code: "FORBIDDEN" });

    // Ni siquiera sobre su propia orden: lo suyo es cancelarla entera.
    asSession(customer.userId, "customer");
    expect(
      await addOrderItem({
        idempotencyKey: key(),
        orderNumber: order.orderNumber,
        variantId: order.variants[0],
        quantity: 1,
      }),
    ).toMatchObject({ ok: false, code: "FORBIDDEN" });

    expect(await counters(order.variants[0])).toMatchObject({
      reservedStock: 2,
    });
  });

  test("subir la cantidad reserva la diferencia", async () => {
    const customer = await createCustomer();
    const ana = await createCustomer();
    const order = await createOrderFor(customer, [{ stock: 10, quantity: 2 }]);

    asSession(ana.userId, "admin");
    const r = await increaseItemQuantity({
      orderNumber: order.orderNumber,
      itemId: order.items[0],
      quantity: 5,
    });

    expect(r).toEqual({ ok: true, data: { quantity: 5 } });
    expect(await counters(order.variants[0])).toEqual({
      stockTotal: 10,
      reservedStock: 5,
    });
    // Y el disponible que va a ver el próximo diálogo bajó igual: 8 → 5.
    const after = (await readAdminOrder(order.orderNumber))!;
    expect(after.items[0].available).toBe(5);
  });

  test("agregar un producto que no estaba crea su renglón", async () => {
    const customer = await createCustomer();
    const ana = await createCustomer();
    const order = await createOrderFor(customer, [{ stock: 10, quantity: 2 }]);
    const { variantId } = await createVariant({ total: 4 });

    asSession(ana.userId, "admin");
    const r = await addOrderItem({
      idempotencyKey: key(),
      orderNumber: order.orderNumber,
      variantId,
      quantity: 3,
    });

    expect(r).toEqual({
      ok: true,
      data: { mergedIntoLine: false, quantity: 3, repeated: false },
    });
    expect(await counters(variantId)).toEqual({
      stockTotal: 4,
      reservedStock: 3,
    });
    expect((await readAdminOrder(order.orderNumber))!.items).toHaveLength(2);
  });

  test("agregar lo que ya está suma sobre su renglón", async () => {
    const customer = await createCustomer();
    const ana = await createCustomer();
    const order = await createOrderFor(customer, [{ stock: 10, quantity: 2 }]);

    asSession(ana.userId, "admin");
    const r = await addOrderItem({
      idempotencyKey: key(),
      orderNumber: order.orderNumber,
      variantId: order.variants[0],
      quantity: 2,
    });

    expect(r).toEqual({
      ok: true,
      data: { mergedIntoLine: true, quantity: 4, repeated: false },
    });
    const after = (await readAdminOrder(order.orderNumber))!;
    expect(after.items).toHaveLength(1);
    expect(after.items[0].quantity).toBe(4);
  });

  test("sin stock no se suma, y el mensaje dice cuántas quedan", async () => {
    const customer = await createCustomer();
    const ana = await createCustomer();
    // 5 en total con 2 reservadas por esta orden: quedan 3.
    const order = await createOrderFor(customer, [{ stock: 5, quantity: 2 }]);

    asSession(ana.userId, "admin");
    const r = await increaseItemQuantity({
      orderNumber: order.orderNumber,
      itemId: order.items[0],
      quantity: 9,
    });

    expect(r).toMatchObject({ ok: false, code: "INSUFFICIENT_STOCK" });
    if (r.ok) return;
    // A diferencia de la manual (RF-24), acá la venta todavía no ocurrió.
    expect(r.message).toContain("3 unidades");
    expect(await counters(order.variants[0])).toMatchObject({
      reservedStock: 2,
    });
  });

  test("el número de la URL tiene que llevar a SU orden", async () => {
    const customer = await createCustomer();
    const ana = await createCustomer();
    const ownOrder = await createOrderFor(customer, [
      { stock: 10, quantity: 2 },
    ]);
    const foreignOrder = await createOrderFor(customer, [
      { stock: 10, quantity: 4 },
    ]);

    asSession(ana.userId, "admin");

    const crossed = await increaseItemQuantity({
      orderNumber: ownOrder.orderNumber,
      itemId: foreignOrder.items[0],
      quantity: 6,
    });
    expect(crossed).toMatchObject({ ok: false, code: "NOT_FOUND" });
    expect(await counters(foreignOrder.variants[0])).toMatchObject({
      reservedStock: 4,
    });

    const fake = await addOrderItem({
      idempotencyKey: key(),
      orderNumber: 999_999_999,
      variantId: ownOrder.variants[0],
      quantity: 1,
    });
    expect(fake).toMatchObject({ ok: false, code: "NOT_FOUND" });
  });

  test("a una orden finalizada no se le suma (RF-13)", async () => {
    const customer = await createCustomer();
    const ana = await createCustomer();
    const order = await createOrderFor(customer, [{ stock: 10, quantity: 2 }]);
    await db.transaction((tx) => finalizeOrder(tx, { orderId: order.orderId }));

    asSession(ana.userId, "admin");
    expect(
      await increaseItemQuantity({
        orderNumber: order.orderNumber,
        itemId: order.items[0],
        quantity: 3,
      }),
    ).toMatchObject({ ok: false, code: "INVALID_ORDER_STATE" });
    expect(
      await addOrderItem({
        idempotencyKey: key(),
        orderNumber: order.orderNumber,
        variantId: order.variants[0],
        quantity: 1,
      }),
    ).toMatchObject({ ok: false, code: "INVALID_ORDER_STATE" });
  });
});

describe("el reintento no suma dos veces (TS §8.5)", () => {
  test("la misma clave dos veces suma una sola vez", async () => {
    const customer = await createCustomer();
    const ana = await createCustomer();
    const order = await createOrderFor(customer, [{ stock: 10, quantity: 2 }]);
    const sent = {
      idempotencyKey: key(),
      orderNumber: order.orderNumber,
      variantId: order.variants[0],
      quantity: 3,
    };

    asSession(ana.userId, "admin");
    expect(await addOrderItem(sent)).toMatchObject({
      ok: true,
      data: { quantity: 5, repeated: false },
    });
    expect(await addOrderItem(sent)).toEqual({
      ok: true,
      data: { repeated: true },
    });

    expect((await readAdminOrder(order.orderNumber))!.items[0].quantity).toBe(
      5,
    );
    expect(await counters(order.variants[0])).toMatchObject({
      reservedStock: 5,
    });
  });

  test("dos claves, el mismo producto: suma dos veces", async () => {
    const customer = await createCustomer();
    const ana = await createCustomer();
    const order = await createOrderFor(customer, [{ stock: 10, quantity: 2 }]);

    asSession(ana.userId, "admin");
    for (let i = 0; i < 2; i++) {
      await addOrderItem({
        idempotencyKey: key(),
        orderNumber: order.orderNumber,
        variantId: order.variants[0],
        quantity: 1,
      });
    }

    expect((await readAdminOrder(order.orderNumber))!.items[0].quantity).toBe(
      4,
    );
  });

  test("si el primer intento falló, el reintento con la misma clave suma", async () => {
    const customer = await createCustomer();
    const ana = await createCustomer();
    // 5 en total con 2 reservadas: pedir 4 no entra.
    const order = await createOrderFor(customer, [{ stock: 5, quantity: 2 }]);
    const sent = {
      idempotencyKey: key(),
      orderNumber: order.orderNumber,
      variantId: order.variants[0],
      quantity: 4,
    };

    asSession(ana.userId, "admin");
    expect(await addOrderItem(sent)).toMatchObject({
      ok: false,
      code: "INSUFFICIENT_STOCK",
    });

    await db.execute(sql`
      UPDATE product_variants SET stock_total = 10
       WHERE id = ${order.variants[0]}`);

    expect(await addOrderItem(sent)).toMatchObject({
      ok: true,
      data: { quantity: 6, repeated: false },
    });
  });
});
