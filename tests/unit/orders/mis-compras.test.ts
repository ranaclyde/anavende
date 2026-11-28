import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test, vi } from "vitest";

import { db } from "@/db";
import { contadores, limpiar, unaVariante } from "@/tests/apoyo/catalogo";
import {
  agregarAlCarrito,
  limpiarCompradores,
  unComprador,
  type Comprador,
} from "@/tests/apoyo/compradores";
import { historial, limpiarOrdenes } from "@/tests/apoyo/ordenes";

/**
 * «Mis compras» y la cancelación por el comprador (RF-07, RF-23, RF-34 · TS
 * §8.1, §13.8). La sesión se simula (una real pediría GoTrue y cookies); la
 * base es de verdad, que es donde vive lo que se prueba.
 */

const sesion = vi.hoisted(() => ({ actual: null as unknown }));
vi.mock("@/lib/session", () => ({ getSession: async () => sesion.actual }));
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

function comoSesionDe(userId: string) {
  sesion.actual = {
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
  sesion.actual = null;
  await limpiarOrdenes();
  await limpiarCompradores();
  await limpiar();
});

async function ordenDe(
  comprador: Comprador,
  variantId: string,
  cantidad: number,
): Promise<{ orderId: string; numero: number }> {
  await agregarAlCarrito(comprador.cartId, variantId, cantidad);
  const { orderId, orderNumber } = await createOrderFromCart({
    userId: comprador.userId,
    idempotencyKey: randomUUID(),
    delivery: { kind: "envio", addressId: comprador.addressId },
    customerName: "Rosa Pereyra",
    customerEmail: "rosa@ejemplo.test",
    customerPhone: "+5492920111111",
    expected: [{ variantId, unitPrice: "1000.00", quantity: cantidad }],
  });
  return { orderId, numero: orderNumber };
}

describe("el historial", () => {
  test("trae las compras del comprador, de la más nueva a la más vieja", async () => {
    const comprador = await unComprador();
    const primera = await ordenDe(
      comprador,
      (await unaVariante({ total: 10 })).variantId,
      1,
    );
    const segunda = await ordenDe(
      comprador,
      (await unaVariante({ total: 10 })).variantId,
      2,
    );

    const { purchases, total } = await readMyPurchases(comprador.userId);

    expect(total).toBe(2);
    expect(purchases.map((c) => c.orderNumber)).toEqual([
      segunda.numero,
      primera.numero,
    ]);
    expect(purchases[0]).toMatchObject({ status: "activa", units: 2 });
    // El precio del snapshot, no el del catálogo de hoy.
    expect(purchases[0].total).toBe("2000.00");
  });

  test("el resumen dice qué se compró y cuántos más hay", async () => {
    const comprador = await unComprador();
    const uno = await unaVariante({ total: 10 });
    const otro = await unaVariante({ total: 10 });
    await agregarAlCarrito(comprador.cartId, uno.variantId, 1);
    await agregarAlCarrito(comprador.cartId, otro.variantId, 1);
    await createOrderFromCart({
      userId: comprador.userId,
      idempotencyKey: randomUUID(),
      delivery: { kind: "retiro" },
      customerName: "Rosa Pereyra",
      customerEmail: null,
      customerPhone: "+5492920111111",
      expected: [
        { variantId: uno.variantId, unitPrice: "1000.00", quantity: 1 },
        { variantId: otro.variantId, unitPrice: "1000.00", quantity: 1 },
      ],
    });

    const { purchases } = await readMyPurchases(comprador.userId);
    expect(purchases[0].summary).toMatch(/ y 1 más$/);

    // Con un solo renglón no dice «y 0 más».
    const solo = await unComprador();
    await ordenDe(solo, (await unaVariante({ total: 5 })).variantId, 1);
    const otras = await readMyPurchases(solo.userId);
    expect(otras.purchases[0].summary).not.toMatch(/más/);
  });

  test("no trae las compras de otro", async () => {
    const comprador = await unComprador();
    const ajeno = await unComprador();
    await ordenDe(comprador, (await unaVariante({ total: 5 })).variantId, 1);

    expect((await readMyPurchases(ajeno.userId)).total).toBe(0);
  });

  test("pagina, y la segunda página no repite la primera", async () => {
    const comprador = await unComprador();
    for (let i = 0; i < 3; i++) {
      await ordenDe(comprador, (await unaVariante({ total: 5 })).variantId, 1);
    }

    const p1 = await readMyPurchases(comprador.userId, {
      page: 1,
      perPage: 2,
    });
    const p2 = await readMyPurchases(comprador.userId, {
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
    const comprador = await unComprador();
    const { numero } = await ordenDe(
      comprador,
      (await unaVariante({ total: 5 })).variantId,
      1,
    );

    const orden = await readCustomerOrder(comprador.userId, numero);
    expect(orden!.status).toBe("activa");
    expect(Number.isNaN(Date.parse(orden!.createdAt))).toBe(false);
  });
});

describe("el arrepentimiento (RF-23, RF-34)", () => {
  test("cancelar libera la reserva y no toca el stock real", async () => {
    const comprador = await unComprador();
    const { variantId } = await unaVariante({ total: 10 });
    const { orderId, numero } = await ordenDe(comprador, variantId, 3);

    expect(await contadores(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 3,
    });

    comoSesionDe(comprador.userId);
    const r = await cancelMyOrder({ orderNumber: numero });

    expect(r).toEqual({ ok: true, data: { cancelled: numero } });
    // La reserva vuelve; el stock real nunca se descontó (§8.1).
    expect(await contadores(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 0,
    });

    const [fila] = await db.execute<{ status: string; cancelada: string }>(sql`
      SELECT status, cancelled_at AS cancelada FROM orders WHERE id = ${orderId}`);
    expect(fila.status).toBe("cancelada");
    expect(fila.cancelada).not.toBeNull();
  });

  test("queda registrado que canceló el comprador, y no la vendedora", async () => {
    const comprador = await unComprador();
    const { orderId, numero } = await ordenDe(
      comprador,
      (await unaVariante({ total: 5 })).variantId,
      1,
    );

    comoSesionDe(comprador.userId);
    await cancelMyOrder({ orderNumber: numero });

    // El autor distingue un arrepentimiento de una cancelación del panel
    // (RF-23).
    expect(await historial(orderId)).toMatchObject([
      { fromStatus: null, toStatus: "activa" },
      {
        fromStatus: "activa",
        toStatus: "cancelada",
        actorUserId: comprador.userId,
      },
    ]);
  });

  test("la orden de otro responde como una que no existe (§13.8)", async () => {
    const comprador = await unComprador();
    const ajeno = await unComprador();
    const { variantId } = await unaVariante({ total: 5 });
    const { numero } = await ordenDe(comprador, variantId, 2);

    comoSesionDe(ajeno.userId);
    const r = await cancelMyOrder({ orderNumber: numero });

    expect(r.ok).toBe(false);
    expect(r).toMatchObject({ code: "NOT_FOUND" });
    expect(await contadores(variantId)).toMatchObject({ reservedStock: 2 });

    // Un número que no existe da exactamente lo mismo: no se puede distinguir
    // «no es tuya» de «no existe».
    const inventada = await cancelMyOrder({ orderNumber: 999_999 });
    expect(inventada).toMatchObject({ ok: false, code: "NOT_FOUND" });
  });

  test("cancelar dos veces no libera dos veces (RF-13)", async () => {
    const comprador = await unComprador();
    const { variantId } = await unaVariante({ total: 10 });
    const { numero } = await ordenDe(comprador, variantId, 2);

    comoSesionDe(comprador.userId);
    expect((await cancelMyOrder({ orderNumber: numero })).ok).toBe(true);

    const segunda = await cancelMyOrder({ orderNumber: numero });
    expect(segunda).toMatchObject({ ok: false, code: "INVALID_ORDER_STATE" });
    // Lo que importa: la reserva volvió UNA vez, no dos.
    expect(await contadores(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 0,
    });
  });
});
