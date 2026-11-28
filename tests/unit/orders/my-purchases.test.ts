import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test, vi } from "vitest";

import { db } from "@/db";
import { counters, cleanCatalog, createVariant } from "@/tests/support/catalog";
import {
  addToCart,
  cleanCustomers,
  createCustomer,
  type Customer,
} from "@/tests/support/customers";
import { statusHistory, cleanOrders } from "@/tests/support/orders";

/**
 * «Mis compras» y la cancelación por el comprador (RF-07, RF-23, RF-34 · TS
 * §8.1, §13.8). La sesión se simula (una real pediría GoTrue y cookies); la
 * base es de verdad, que es donde vive lo que se prueba.
 */

const session = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@/lib/session", () => ({ getSession: async () => session.current }));
vi.mock("@sentry/nextjs", () => ({ captureException: () => undefined }));

/**
 * `refresh()` lanza fuera de una Server Action de verdad, y acá la acción se
 * invoca como una función.
 */
vi.mock("next/cache", () => ({ refresh: () => undefined }));

const { cancelMyOrder } = await import("@/modules/orders/actions");
const { createOrderFromCart } = await import("@/modules/orders/create");
const { readMyPurchases, readCustomerOrder } =
  await import("@/modules/orders/queries");

function asSessionOf(userId: string) {
  session.current = {
    identity: { userId, email: "rosa@ejemplo.test", emailVerified: true },
    role: "customer",
    profile: {
      id: userId,
      email: "rosa@ejemplo.test",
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

async function createOrderFor(
  customer: Customer,
  variantId: string,
  quantity: number,
): Promise<{ orderId: string; orderNumber: number }> {
  await addToCart(customer.cartId, variantId, quantity);
  const { orderId, orderNumber } = await createOrderFromCart({
    userId: customer.userId,
    idempotencyKey: randomUUID(),
    delivery: { kind: "envio", addressId: customer.addressId },
    customerName: "Rosa Pereyra",
    customerEmail: "rosa@ejemplo.test",
    customerPhone: "+5492920111111",
    expected: [{ variantId, unitPrice: "1000.00", quantity }],
  });
  return { orderId, orderNumber };
}

describe("el historial", () => {
  test("trae las compras del comprador, de la más nueva a la más vieja", async () => {
    const customer = await createCustomer();
    const first = await createOrderFor(
      customer,
      (await createVariant({ total: 10 })).variantId,
      1,
    );
    const second = await createOrderFor(
      customer,
      (await createVariant({ total: 10 })).variantId,
      2,
    );

    const { purchases, total } = await readMyPurchases(customer.userId);

    expect(total).toBe(2);
    expect(purchases.map((c) => c.orderNumber)).toEqual([
      second.orderNumber,
      first.orderNumber,
    ]);
    expect(purchases[0]).toMatchObject({ status: "activa", units: 2 });
    // El precio del snapshot, no el del catálogo de hoy.
    expect(purchases[0].total).toBe("2000.00");
  });

  test("el resumen dice qué se compró y cuántos más hay", async () => {
    const customer = await createCustomer();
    const one = await createVariant({ total: 10 });
    const other = await createVariant({ total: 10 });
    await addToCart(customer.cartId, one.variantId, 1);
    await addToCart(customer.cartId, other.variantId, 1);
    await createOrderFromCart({
      userId: customer.userId,
      idempotencyKey: randomUUID(),
      delivery: { kind: "retiro" },
      customerName: "Rosa Pereyra",
      customerEmail: null,
      customerPhone: "+5492920111111",
      expected: [
        { variantId: one.variantId, unitPrice: "1000.00", quantity: 1 },
        { variantId: other.variantId, unitPrice: "1000.00", quantity: 1 },
      ],
    });

    const { purchases } = await readMyPurchases(customer.userId);
    expect(purchases[0].summary).toMatch(/ y 1 más$/);

    // Con un solo renglón no dice «y 0 más».
    const loner = await createCustomer();
    await createOrderFor(
      loner,
      (await createVariant({ total: 5 })).variantId,
      1,
    );
    const others = await readMyPurchases(loner.userId);
    expect(others.purchases[0].summary).not.toMatch(/más/);
  });

  test("no trae las compras de otro", async () => {
    const customer = await createCustomer();
    const foreign = await createCustomer();
    await createOrderFor(
      customer,
      (await createVariant({ total: 5 })).variantId,
      1,
    );

    expect((await readMyPurchases(foreign.userId)).total).toBe(0);
  });

  test("pagina, y la segunda página no repite la primera", async () => {
    const customer = await createCustomer();
    for (let i = 0; i < 3; i++) {
      await createOrderFor(
        customer,
        (await createVariant({ total: 5 })).variantId,
        1,
      );
    }

    const p1 = await readMyPurchases(customer.userId, {
      page: 1,
      perPage: 2,
    });
    const p2 = await readMyPurchases(customer.userId, {
      page: 2,
      perPage: 2,
    });

    expect(p1.total).toBe(3);
    expect(p1.purchases).toHaveLength(2);
    expect(p2.purchases).toHaveLength(1);
    expect(p1.purchases.map((c) => c.orderNumber)).not.toContain(
      p2.purchases[0].orderNumber,
    );
  });

  test("el detalle trae el estado y la fecha (RF-07)", async () => {
    const customer = await createCustomer();
    const { orderNumber } = await createOrderFor(
      customer,
      (await createVariant({ total: 5 })).variantId,
      1,
    );

    const order = await readCustomerOrder(customer.userId, orderNumber);
    expect(order!.status).toBe("activa");
    expect(Number.isNaN(Date.parse(order!.createdAt))).toBe(false);
  });
});

describe("el arrepentimiento (RF-23, RF-34)", () => {
  test("cancelar libera la reserva y no toca el stock real", async () => {
    const customer = await createCustomer();
    const { variantId } = await createVariant({ total: 10 });
    const { orderId, orderNumber } = await createOrderFor(
      customer,
      variantId,
      3,
    );

    expect(await counters(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 3,
    });

    asSessionOf(customer.userId);
    const r = await cancelMyOrder({ orderNumber });

    expect(r).toEqual({ ok: true, data: { cancelled: orderNumber } });
    // La reserva vuelve; el stock real nunca se descontó (§8.1).
    expect(await counters(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 0,
    });

    const [row] = await db.execute<{ status: string; cancelled: string }>(sql`
      SELECT status, cancelled_at AS cancelled FROM orders WHERE id = ${orderId}`);
    expect(row.status).toBe("cancelada");
    expect(row.cancelled).not.toBeNull();
  });

  test("queda registrado que canceló el comprador, y no la vendedora", async () => {
    const customer = await createCustomer();
    const { orderId, orderNumber } = await createOrderFor(
      customer,
      (await createVariant({ total: 5 })).variantId,
      1,
    );

    asSessionOf(customer.userId);
    await cancelMyOrder({ orderNumber });

    // El autor distingue un arrepentimiento de una cancelación del panel
    // (RF-23).
    expect(await statusHistory(orderId)).toMatchObject([
      { fromStatus: null, toStatus: "activa" },
      {
        fromStatus: "activa",
        toStatus: "cancelada",
        actorUserId: customer.userId,
      },
    ]);
  });

  test("la orden de otro responde como una que no existe (§13.8)", async () => {
    const customer = await createCustomer();
    const foreign = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });
    const { orderNumber } = await createOrderFor(customer, variantId, 2);

    asSessionOf(foreign.userId);
    const r = await cancelMyOrder({ orderNumber });

    expect(r.ok).toBe(false);
    expect(r).toMatchObject({ code: "NOT_FOUND" });
    expect(await counters(variantId)).toMatchObject({ reservedStock: 2 });

    // Un número que no existe da exactamente lo mismo: no se puede distinguir
    // «no es tuya» de «no existe».
    const fake = await cancelMyOrder({ orderNumber: 999_999 });
    expect(fake).toMatchObject({ ok: false, code: "NOT_FOUND" });
  });

  test("cancelar dos veces no libera dos veces (RF-13)", async () => {
    const customer = await createCustomer();
    const { variantId } = await createVariant({ total: 10 });
    const { orderNumber } = await createOrderFor(customer, variantId, 2);

    asSessionOf(customer.userId);
    expect((await cancelMyOrder({ orderNumber })).ok).toBe(true);

    const second = await cancelMyOrder({ orderNumber });
    expect(second).toMatchObject({ ok: false, code: "INVALID_ORDER_STATE" });
    // Lo que importa: la reserva volvió UNA vez, no dos.
    expect(await counters(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 0,
    });
  });
});
