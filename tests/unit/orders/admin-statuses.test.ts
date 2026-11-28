import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, test, vi } from "vitest";

import { counters, cleanCatalog, createVariant } from "@/tests/support/catalog";
import {
  addToCart,
  cleanCustomers,
  createCustomer,
  type Customer,
} from "@/tests/support/customers";
import {
  readOrderStatus,
  statusHistory,
  cleanOrders,
} from "@/tests/support/orders";

/**
 * Finalizar y cancelar desde el panel (RF-23, RF-13 · TS §8.1): que la acción
 * haga lo que el diálogo promete. La máquina de estados se prueba en
 * `statuses.test.ts`; acá, el envoltorio y que el comprador vea quién canceló.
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

const { cancelOrderFromAdmin, finalizeOrderFromAdmin } =
  await import("@/modules/orders/actions-admin");
const { cancelMyOrder } = await import("@/modules/orders/actions");
const { createOrderFromCart } = await import("@/modules/orders/create");
const { readCustomerOrder } = await import("@/modules/orders/queries");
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

afterEach(async () => {
  session.current = null;
  await cleanOrders();
  await cleanCustomers();
  await cleanCatalog();
});

/** Una orden web `activa` de un renglón, con el stock que se le pida. */
async function createOrderFor(
  customer: Customer,
  { stock, quantity }: { stock: number; quantity: number },
): Promise<{ orderNumber: number; orderId: string; variantId: string }> {
  const { variantId } = await createVariant({ total: stock });
  await addToCart(customer.cartId, variantId, quantity);

  const { orderId, orderNumber } = await createOrderFromCart({
    userId: customer.userId,
    idempotencyKey: randomUUID(),
    delivery: { kind: "retiro" },
    customerName: "Rosa Pereyra",
    customerEmail: "rosa@ejemplo.test",
    customerPhone: "+5492920111111",
    expected: [{ variantId, unitPrice: "1000.00", quantity }],
  });

  return { orderNumber, orderId, variantId };
}

describe("quién puede resolver una orden", () => {
  test("sin sesión no se finaliza ni se cancela", async () => {
    const customer = await createCustomer();
    const order = await createOrderFor(customer, { stock: 10, quantity: 2 });

    expect(
      await finalizeOrderFromAdmin({ orderNumber: order.orderNumber }),
    ).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
    });
    expect(
      await cancelOrderFromAdmin({ orderNumber: order.orderNumber }),
    ).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
    });

    expect(await counters(order.variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 2,
    });
    expect(await readOrderStatus(order.orderId)).toMatchObject({
      status: "activa",
    });
  });

  test("el comprador no finaliza la suya, aunque pueda cancelarla", async () => {
    const customer = await createCustomer();
    const order = await createOrderFor(customer, { stock: 10, quantity: 2 });

    asSession(customer.userId, "customer");

    // Finalizar es afirmar que se entregó, y eso lo dice la vendedora.
    expect(
      await finalizeOrderFromAdmin({ orderNumber: order.orderNumber }),
    ).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
    });
    // Lo suyo es `cancelMyOrder`, que busca también por dueño (§13.8).
    expect(
      await cancelOrderFromAdmin({ orderNumber: order.orderNumber }),
    ).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
    });
    expect(await readOrderStatus(order.orderId)).toMatchObject({
      status: "activa",
    });
  });

  test("un número que no existe no encuentra nada", async () => {
    const ana = await createCustomer();
    asSession(ana.userId, "admin");

    expect(
      await finalizeOrderFromAdmin({ orderNumber: 999_999_999 }),
    ).toMatchObject({
      ok: false,
      code: "NOT_FOUND",
    });
    expect(
      await cancelOrderFromAdmin({ orderNumber: 999_999_999 }),
    ).toMatchObject({
      ok: false,
      code: "NOT_FOUND",
    });
  });
});

describe("finalizar (RF-23)", () => {
  test("descuenta el stock real, suelta la reserva y deja quién fue", async () => {
    const customer = await createCustomer();
    const ana = await createCustomer();
    const order = await createOrderFor(customer, { stock: 10, quantity: 3 });

    asSession(ana.userId, "admin");
    const r = await finalizeOrderFromAdmin({ orderNumber: order.orderNumber });

    expect(r).toEqual({ ok: true, data: { orderNumber: order.orderNumber } });

    // Lo que promete el diálogo: el stock baja y el disponible queda igual.
    // Antes: 10 − 3 reservadas = 7 disponibles. Después: 7 − 0 = 7.
    expect(await counters(order.variantId)).toEqual({
      stockTotal: 7,
      reservedStock: 0,
    });

    const after = await readOrderStatus(order.orderId);
    expect(after.status).toBe("finalizada");
    expect(after.finalizedAt).not.toBeNull();
    expect(after.cancelledAt).toBeNull();

    // RF-23: autor y fecha en el historial. Sin motivo, que es de cancelar.
    expect((await statusHistory(order.orderId)).at(-1)).toMatchObject({
      fromStatus: "activa",
      toStatus: "finalizada",
      reason: null,
      actorUserId: ana.userId,
    });
  });

  test("una finalizada no se vuelve a finalizar ni se cancela (RF-13)", async () => {
    const customer = await createCustomer();
    const ana = await createCustomer();
    const order = await createOrderFor(customer, { stock: 10, quantity: 3 });

    asSession(ana.userId, "admin");
    expect(
      await finalizeOrderFromAdmin({ orderNumber: order.orderNumber }),
    ).toMatchObject({
      ok: true,
    });

    // Dos pestañas abiertas, o dos clics. El stock no se descuenta dos veces.
    expect(
      await finalizeOrderFromAdmin({ orderNumber: order.orderNumber }),
    ).toMatchObject({
      ok: false,
      code: "INVALID_ORDER_STATE",
    });
    expect(
      await cancelOrderFromAdmin({ orderNumber: order.orderNumber }),
    ).toMatchObject({
      ok: false,
      code: "INVALID_ORDER_STATE",
    });

    expect(await counters(order.variantId)).toEqual({
      stockTotal: 7,
      reservedStock: 0,
    });
  });
});

describe("cancelar desde el panel (RF-23)", () => {
  test("libera la reserva sin tocar el stock real, y guarda el motivo", async () => {
    const customer = await createCustomer();
    const ana = await createCustomer();
    const order = await createOrderFor(customer, { stock: 10, quantity: 4 });

    asSession(ana.userId, "admin");
    const r = await cancelOrderFromAdmin({
      orderNumber: order.orderNumber,
      reason: "Nos quedamos sin stock del rojo",
    });

    expect(r).toEqual({ ok: true, data: { orderNumber: order.orderNumber } });
    // Al revés de finalizar: el total no se mueve y el disponible sube.
    expect(await counters(order.variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 0,
    });

    const after = await readOrderStatus(order.orderId);
    expect(after.status).toBe("cancelada");
    expect(after.cancelledAt).not.toBeNull();
    expect(after.finalizedAt).toBeNull();

    expect((await statusHistory(order.orderId)).at(-1)).toMatchObject({
      fromStatus: "activa",
      toStatus: "cancelada",
      reason: "Nos quedamos sin stock del rojo",
      actorUserId: ana.userId,
    });
  });

  test("sin motivo, o con uno en blanco, se guarda NULL y no una cadena vacía", async () => {
    const customer = await createCustomer();
    const ana = await createCustomer();
    const noReason = await createOrderFor(customer, { stock: 5, quantity: 1 });
    const blankReason = await createOrderFor(customer, {
      stock: 5,
      quantity: 1,
    });

    asSession(ana.userId, "admin");
    expect(
      await cancelOrderFromAdmin({ orderNumber: noReason.orderNumber }),
    ).toMatchObject({
      ok: true,
    });
    // Espacios: quien abrió el campo, lo tocó y se arrepintió.
    expect(
      await cancelOrderFromAdmin({
        orderNumber: blankReason.orderNumber,
        reason: "   ",
      }),
    ).toMatchObject({ ok: true });

    // Un `reason = ''` se lee como «hay un motivo» y termina en un «Motivo:»
    // sin nada al lado, en el panel y en la pantalla del comprador.
    expect((await statusHistory(noReason.orderId)).at(-1)).toMatchObject({
      reason: null,
    });
    expect((await statusHistory(blankReason.orderId)).at(-1)).toMatchObject({
      reason: null,
    });
  });

  test("un motivo interminable se rechaza y la orden no se toca", async () => {
    const customer = await createCustomer();
    const ana = await createCustomer();
    const order = await createOrderFor(customer, { stock: 5, quantity: 1 });

    asSession(ana.userId, "admin");
    const r = await cancelOrderFromAdmin({
      orderNumber: order.orderNumber,
      reason: "x".repeat(301),
    });

    expect(r).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(await readOrderStatus(order.orderId)).toMatchObject({
      status: "activa",
    });
    expect(await counters(order.variantId)).toMatchObject({
      reservedStock: 1,
    });
  });

  test("el panel la muestra cancelada, con el motivo en el historial", async () => {
    const customer = await createCustomer();
    const ana = await createCustomer();
    const order = await createOrderFor(customer, { stock: 5, quantity: 2 });

    asSession(ana.userId, "admin");
    await cancelOrderFromAdmin({
      orderNumber: order.orderNumber,
      reason: "No contestó",
    });

    const after = (await readAdminOrder(order.orderNumber))!;
    expect(after.status).toBe("cancelada");
    // NO fue el comprador: lo distingue de un arrepentimiento (RF-23).
    expect(after.history.at(-1)).toMatchObject({
      to: "cancelada",
      reason: "No contestó",
      isCustomer: false,
    });
  });
});

describe("lo que ve el comprador cuando le cancelan (RF-23)", () => {
  test("la cancelación de la vendedora llega con su motivo", async () => {
    const customer = await createCustomer();
    const ana = await createCustomer();
    const order = await createOrderFor(customer, { stock: 5, quantity: 1 });

    asSession(ana.userId, "admin");
    await cancelOrderFromAdmin({
      orderNumber: order.orderNumber,
      reason: "Nos quedamos sin stock del rojo",
    });

    const theirs = (await readCustomerOrder(
      customer.userId,
      order.orderNumber,
    ))!;
    // Sin esto, la pantalla le diría «Cancelaste este pedido» a alguien a
    // quien se lo cancelaron.
    expect(theirs.cancellation).toEqual({
      byShop: true,
      reason: "Nos quedamos sin stock del rojo",
    });
  });

  test("su propio arrepentimiento no se lee como cancelación de la tienda", async () => {
    const customer = await createCustomer();
    const order = await createOrderFor(customer, { stock: 5, quantity: 1 });

    asSession(customer.userId, "customer");
    expect(
      await cancelMyOrder({ orderNumber: order.orderNumber }),
    ).toMatchObject({
      ok: true,
    });

    const theirs = (await readCustomerOrder(
      customer.userId,
      order.orderNumber,
    ))!;
    expect(theirs.cancellation).toEqual({ byShop: false, reason: null });
  });

  test("una orden activa no tiene cancelación que contar", async () => {
    const customer = await createCustomer();
    const order = await createOrderFor(customer, { stock: 5, quantity: 1 });

    const theirs = (await readCustomerOrder(
      customer.userId,
      order.orderNumber,
    ))!;
    expect(theirs.cancellation).toBeNull();
  });
});
