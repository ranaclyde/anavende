import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, test, vi } from "vitest";

import { contadores, limpiar, unaVariante } from "@/tests/apoyo/catalogo";
import {
  agregarAlCarrito,
  limpiarCompradores,
  unComprador,
  type Comprador,
} from "@/tests/apoyo/compradores";
import {
  estadoDeLaOrden,
  historial,
  limpiarOrdenes,
} from "@/tests/apoyo/ordenes";

/**
 * Finalizar y cancelar desde el panel (RF-23, RF-13 · TS §8.1): que la acción
 * haga lo que el diálogo promete. La máquina de estados se prueba en
 * `estados.test.ts`; acá, el envoltorio y que el comprador vea quién canceló.
 */

const sesion = vi.hoisted(() => ({ actual: null as unknown }));
vi.mock("@/lib/session", () => ({
  getSession: async () => sesion.actual,
  // Sin sesión es sin cuenta: lo de una cuenta sin perfil lo prueba
  // `tests/unit/seguridad/accion-sin-perfil.test.ts`.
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

function comoSesion(userId: string, role: "admin" | "customer") {
  sesion.actual = {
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
  sesion.actual = null;
  await limpiarOrdenes();
  await limpiarCompradores();
  await limpiar();
});

/** Una orden web `activa` de un renglón, con el stock que se le pida. */
async function unaOrdenDe(
  comprador: Comprador,
  { stock, cantidad }: { stock: number; cantidad: number },
): Promise<{ numero: number; orderId: string; variantId: string }> {
  const { variantId } = await unaVariante({ total: stock });
  await agregarAlCarrito(comprador.cartId, variantId, cantidad);

  const { orderId, orderNumber } = await createOrderFromCart({
    userId: comprador.userId,
    idempotencyKey: randomUUID(),
    delivery: { kind: "retiro" },
    customerName: "Rosa Pereyra",
    customerEmail: "rosa@ejemplo.test",
    customerPhone: "+5492920111111",
    expected: [{ variantId, unitPrice: "1000.00", quantity: cantidad }],
  });

  return { numero: orderNumber, orderId, variantId };
}

describe("quién puede resolver una orden", () => {
  test("sin sesión no se finaliza ni se cancela", async () => {
    const comprador = await unComprador();
    const orden = await unaOrdenDe(comprador, { stock: 10, cantidad: 2 });

    expect(
      await finalizeOrderFromAdmin({ orderNumber: orden.numero }),
    ).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
    });
    expect(
      await cancelOrderFromAdmin({ orderNumber: orden.numero }),
    ).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
    });

    expect(await contadores(orden.variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 2,
    });
    expect(await estadoDeLaOrden(orden.orderId)).toMatchObject({
      status: "activa",
    });
  });

  test("el comprador no finaliza la suya, aunque pueda cancelarla", async () => {
    const comprador = await unComprador();
    const orden = await unaOrdenDe(comprador, { stock: 10, cantidad: 2 });

    comoSesion(comprador.userId, "customer");

    // Finalizar es afirmar que se entregó, y eso lo dice la vendedora.
    expect(
      await finalizeOrderFromAdmin({ orderNumber: orden.numero }),
    ).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
    });
    // Lo suyo es `cancelMyOrder`, que busca también por dueño (§13.8).
    expect(
      await cancelOrderFromAdmin({ orderNumber: orden.numero }),
    ).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
    });
    expect(await estadoDeLaOrden(orden.orderId)).toMatchObject({
      status: "activa",
    });
  });

  test("un número que no existe no encuentra nada", async () => {
    const ana = await unComprador();
    comoSesion(ana.userId, "admin");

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
    const comprador = await unComprador();
    const ana = await unComprador();
    const orden = await unaOrdenDe(comprador, { stock: 10, cantidad: 3 });

    comoSesion(ana.userId, "admin");
    const r = await finalizeOrderFromAdmin({ orderNumber: orden.numero });

    expect(r).toEqual({ ok: true, data: { orderNumber: orden.numero } });

    // Lo que promete el diálogo: el stock baja y el disponible queda igual.
    // Antes: 10 − 3 reservadas = 7 disponibles. Después: 7 − 0 = 7.
    expect(await contadores(orden.variantId)).toEqual({
      stockTotal: 7,
      reservedStock: 0,
    });

    const quedo = await estadoDeLaOrden(orden.orderId);
    expect(quedo.status).toBe("finalizada");
    expect(quedo.finalizedAt).not.toBeNull();
    expect(quedo.cancelledAt).toBeNull();

    // RF-23: autor y fecha en el historial. Sin motivo, que es de cancelar.
    expect((await historial(orden.orderId)).at(-1)).toMatchObject({
      fromStatus: "activa",
      toStatus: "finalizada",
      reason: null,
      actorUserId: ana.userId,
    });
  });

  test("una finalizada no se vuelve a finalizar ni se cancela (RF-13)", async () => {
    const comprador = await unComprador();
    const ana = await unComprador();
    const orden = await unaOrdenDe(comprador, { stock: 10, cantidad: 3 });

    comoSesion(ana.userId, "admin");
    expect(
      await finalizeOrderFromAdmin({ orderNumber: orden.numero }),
    ).toMatchObject({
      ok: true,
    });

    // Dos pestañas abiertas, o dos clics. El stock no se descuenta dos veces.
    expect(
      await finalizeOrderFromAdmin({ orderNumber: orden.numero }),
    ).toMatchObject({
      ok: false,
      code: "INVALID_ORDER_STATE",
    });
    expect(
      await cancelOrderFromAdmin({ orderNumber: orden.numero }),
    ).toMatchObject({
      ok: false,
      code: "INVALID_ORDER_STATE",
    });

    expect(await contadores(orden.variantId)).toEqual({
      stockTotal: 7,
      reservedStock: 0,
    });
  });
});

describe("cancelar desde el panel (RF-23)", () => {
  test("libera la reserva sin tocar el stock real, y guarda el motivo", async () => {
    const comprador = await unComprador();
    const ana = await unComprador();
    const orden = await unaOrdenDe(comprador, { stock: 10, cantidad: 4 });

    comoSesion(ana.userId, "admin");
    const r = await cancelOrderFromAdmin({
      orderNumber: orden.numero,
      reason: "Nos quedamos sin stock del rojo",
    });

    expect(r).toEqual({ ok: true, data: { orderNumber: orden.numero } });
    // Al revés de finalizar: el total no se mueve y el disponible sube.
    expect(await contadores(orden.variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 0,
    });

    const quedo = await estadoDeLaOrden(orden.orderId);
    expect(quedo.status).toBe("cancelada");
    expect(quedo.cancelledAt).not.toBeNull();
    expect(quedo.finalizedAt).toBeNull();

    expect((await historial(orden.orderId)).at(-1)).toMatchObject({
      fromStatus: "activa",
      toStatus: "cancelada",
      reason: "Nos quedamos sin stock del rojo",
      actorUserId: ana.userId,
    });
  });

  test("sin motivo, o con uno en blanco, se guarda NULL y no una cadena vacía", async () => {
    const comprador = await unComprador();
    const ana = await unComprador();
    const sinMotivo = await unaOrdenDe(comprador, { stock: 5, cantidad: 1 });
    const enBlanco = await unaOrdenDe(comprador, { stock: 5, cantidad: 1 });

    comoSesion(ana.userId, "admin");
    expect(
      await cancelOrderFromAdmin({ orderNumber: sinMotivo.numero }),
    ).toMatchObject({
      ok: true,
    });
    // Espacios: quien abrió el campo, lo tocó y se arrepintió.
    expect(
      await cancelOrderFromAdmin({
        orderNumber: enBlanco.numero,
        reason: "   ",
      }),
    ).toMatchObject({ ok: true });

    // Un `reason = ''` se lee como «hay un motivo» y termina en un «Motivo:»
    // sin nada al lado, en el panel y en la pantalla del comprador.
    expect((await historial(sinMotivo.orderId)).at(-1)).toMatchObject({
      reason: null,
    });
    expect((await historial(enBlanco.orderId)).at(-1)).toMatchObject({
      reason: null,
    });
  });

  test("un motivo interminable se rechaza y la orden no se toca", async () => {
    const comprador = await unComprador();
    const ana = await unComprador();
    const orden = await unaOrdenDe(comprador, { stock: 5, cantidad: 1 });

    comoSesion(ana.userId, "admin");
    const r = await cancelOrderFromAdmin({
      orderNumber: orden.numero,
      reason: "x".repeat(301),
    });

    expect(r).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(await estadoDeLaOrden(orden.orderId)).toMatchObject({
      status: "activa",
    });
    expect(await contadores(orden.variantId)).toMatchObject({
      reservedStock: 1,
    });
  });

  test("el panel la muestra cancelada, con el motivo en el historial", async () => {
    const comprador = await unComprador();
    const ana = await unComprador();
    const orden = await unaOrdenDe(comprador, { stock: 5, cantidad: 2 });

    comoSesion(ana.userId, "admin");
    await cancelOrderFromAdmin({
      orderNumber: orden.numero,
      reason: "No contestó",
    });

    const quedo = (await readAdminOrder(orden.numero))!;
    expect(quedo.status).toBe("cancelada");
    // NO fue el comprador: lo distingue de un arrepentimiento (RF-23).
    expect(quedo.history.at(-1)).toMatchObject({
      to: "cancelada",
      reason: "No contestó",
      isCustomer: false,
    });
  });
});

describe("lo que ve el comprador cuando le cancelan (RF-23)", () => {
  test("la cancelación de la vendedora llega con su motivo", async () => {
    const comprador = await unComprador();
    const ana = await unComprador();
    const orden = await unaOrdenDe(comprador, { stock: 5, cantidad: 1 });

    comoSesion(ana.userId, "admin");
    await cancelOrderFromAdmin({
      orderNumber: orden.numero,
      reason: "Nos quedamos sin stock del rojo",
    });

    const suya = (await readCustomerOrder(comprador.userId, orden.numero))!;
    // Sin esto, la pantalla le diría «Cancelaste este pedido» a alguien a
    // quien se lo cancelaron.
    expect(suya.cancellation).toEqual({
      byShop: true,
      reason: "Nos quedamos sin stock del rojo",
    });
  });

  test("su propio arrepentimiento no se lee como cancelación de la tienda", async () => {
    const comprador = await unComprador();
    const orden = await unaOrdenDe(comprador, { stock: 5, cantidad: 1 });

    comoSesion(comprador.userId, "customer");
    expect(await cancelMyOrder({ orderNumber: orden.numero })).toMatchObject({
      ok: true,
    });

    const suya = (await readCustomerOrder(comprador.userId, orden.numero))!;
    expect(suya.cancellation).toEqual({ byShop: false, reason: null });
  });

  test("una orden activa no tiene cancelación que contar", async () => {
    const comprador = await unComprador();
    const orden = await unaOrdenDe(comprador, { stock: 5, cantidad: 1 });

    const suya = (await readCustomerOrder(comprador.userId, orden.numero))!;
    expect(suya.cancellation).toBeNull();
  });
});
