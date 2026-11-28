import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test, vi } from "vitest";

import { db } from "@/db";
import { TIME_ZONE } from "@/lib/dates";
import {
  contadores,
  limpiar,
  movimientos,
  unaVariante,
} from "@/tests/apoyo/catalogo";
import { limpiarCompradores, unComprador } from "@/tests/apoyo/compradores";
import {
  limpiarOrdenes,
  renglonesDeLaOrden,
  unaOrdenActiva,
} from "@/tests/apoyo/ordenes";

/**
 * Devoluciones en el panel (RF-25). El dominio se prueba en
 * `registrar.test.ts`; acá, el envoltorio (permisos, número de la URL, motivo
 * obligatorio) y las lecturas de la pantalla.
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

const { voidReturn, recordReturn } = await import("@/modules/returns/actions");
const { orderReturns, returnedByItem, listReturns } =
  await import("@/modules/returns/queries");
const { EMPTY_FILTERS } = await import("@/modules/returns/filters");
const { finalizarOrden } = await import("@/modules/orders/estados");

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

/** El número de la orden, que es lo que viaja en la URL del panel. */
async function numeroDe(orderId: string): Promise<number> {
  const [fila] = await db.execute<{ numero: number }>(sql`
    SELECT order_number AS numero FROM orders WHERE id = ${orderId}`);
  return fila.numero;
}

type OrdenDePrueba = {
  orderId: string;
  numero: number;
  items: { orderItemId: string; variantId: string }[];
};

/**
 * Una orden **finalizada** con uno o más renglones: es la única sobre la que
 * se devuelve. Cada renglón nace con `total` en stock y `cantidad` vendidas,
 * así que después de la venta quedan `total − cantidad`.
 */
async function ordenVendida(
  renglones: readonly { total: number; cantidad: number }[] = [
    { total: 10, cantidad: 4 },
  ],
): Promise<OrdenDePrueba> {
  const variantes = await Promise.all(
    renglones.map((r) =>
      unaVariante({ total: r.total, reservado: r.cantidad }),
    ),
  );

  const { orderId } = await unaOrdenActiva(
    variantes.map((v, i) => ({
      variantId: v.variantId,
      quantity: renglones[i].cantidad,
    })),
  );
  await db.transaction((tx) => finalizarOrden(tx, { orderId }));

  const filas = await renglonesDeLaOrden(orderId);
  return {
    orderId,
    numero: await numeroDe(orderId),
    // Por `variantId`, porque `renglonesDeLaOrden` ordena por fecha de alta y
    // acá hace falta saber cuál es cuál.
    items: variantes.map((v) => ({
      variantId: v.variantId,
      orderItemId: filas.find((f) => f.variantId === v.variantId)!.id,
    })),
  };
}

describe("quién puede devolver", () => {
  test("sin sesión no se registra ninguna devolución", async () => {
    const orden = await ordenVendida();

    expect(
      await recordReturn({
        orderNumber: orden.numero,
        reason: "Se arrepintió",
        items: [
          { itemId: orden.items[0].orderItemId, quantity: 1, restocks: true },
        ],
      }),
    ).toMatchObject({ ok: false, code: "FORBIDDEN" });

    // El rechazo es antes de tocar nada: 10 − 4 vendidas siguen siendo 6.
    expect(await contadores(orden.items[0].variantId)).toEqual({
      stockTotal: 6,
      reservedStock: 0,
    });
  });

  test("el comprador no registra devoluciones, ni de su propia orden", async () => {
    const comprador = await unComprador();
    const orden = await ordenVendida();

    comoSesion(comprador.userId, "customer");

    // FA-15: las registra la administradora; el comprador solo cancela (RF-23).
    expect(
      await recordReturn({
        orderNumber: orden.numero,
        reason: "Se arrepintió",
        items: [
          { itemId: orden.items[0].orderItemId, quantity: 1, restocks: true },
        ],
      }),
    ).toMatchObject({ ok: false, code: "FORBIDDEN" });
  });

  test("un número de orden que no existe no encuentra nada", async () => {
    const ana = await unComprador();
    comoSesion(ana.userId, "admin");

    expect(
      await recordReturn({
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
    const ana = await unComprador();
    const orden = await ordenVendida();

    comoSesion(ana.userId, "admin");
    const r = await recordReturn({
      orderNumber: orden.numero,
      reason: "Le quedaba chico",
      items: [
        { itemId: orden.items[0].orderItemId, quantity: 3, restocks: true },
      ],
    });

    expect(r.ok).toBe(true);

    // 10 − 4 vendidas = 6, y vuelven 3.
    expect(await contadores(orden.items[0].variantId)).toEqual({
      stockTotal: 9,
      reservedStock: 0,
    });

    const [devolucion] = await orderReturns(orden.numero);
    expect(devolucion).toMatchObject({
      status: "registrada",
      reason: "Le quedaba chico",
      units: 3,
      // 3 unidades al precio del renglón (`unaOrdenActiva` vende a 1000).
      amount: "3000.00",
    });
    // RF-25 pide saber quién la registró: es el perfil de la sesión.
    expect(devolucion.author).not.toBeNull();
    expect(devolucion.items).toEqual([
      expect.objectContaining({ quantity: 3, restocks: true, reason: null }),
    ]);
  });

  test("sin reposición no toca el stock y guarda el motivo del renglón", async () => {
    const ana = await unComprador();
    const orden = await ordenVendida();

    comoSesion(ana.userId, "admin");
    await recordReturn({
      orderNumber: orden.numero,
      reason: "Vino fallado",
      items: [
        {
          itemId: orden.items[0].orderItemId,
          quantity: 2,
          restocks: false,
          reason: "Llegó con la pantalla rota",
        },
      ],
    });

    // El producto volvió roto: no hay nada que vender (§8.1).
    expect(await contadores(orden.items[0].variantId)).toEqual({
      stockTotal: 6,
      reservedStock: 0,
    });
    expect(await movimientos(orden.items[0].variantId)).toHaveLength(1);

    const [devolucion] = await orderReturns(orden.numero);
    expect(devolucion.items[0]).toMatchObject({
      restocks: false,
      reason: "Llegó con la pantalla rota",
    });
  });

  test("lo que repone no guarda motivo de renglón, aunque venga uno", async () => {
    const ana = await unComprador();
    const orden = await ordenVendida();

    comoSesion(ana.userId, "admin");
    // La pantalla esconde el campo, pero el texto pudo quedar escrito de antes.
    await recordReturn({
      orderNumber: orden.numero,
      reason: "Se arrepintió",
      items: [
        {
          itemId: orden.items[0].orderItemId,
          quantity: 1,
          restocks: true,
          reason: "Llegó con la pantalla rota",
        },
      ],
    });

    const [devolucion] = await orderReturns(orden.numero);
    expect(devolucion.items[0]).toMatchObject({ restocks: true, reason: null });
  });

  test("una devolución mezcla renglones que reponen y renglones que no", async () => {
    const ana = await unComprador();
    const orden = await ordenVendida([
      { total: 10, cantidad: 4 },
      { total: 5, cantidad: 2 },
    ]);

    comoSesion(ana.userId, "admin");
    await recordReturn({
      orderNumber: orden.numero,
      reason: "Devolvió las dos cosas",
      items: [
        { itemId: orden.items[0].orderItemId, quantity: 2, restocks: true },
        { itemId: orden.items[1].orderItemId, quantity: 1, restocks: false },
      ],
    });

    // El primero vuelve a la góndola; el segundo se descarta.
    expect(await contadores(orden.items[0].variantId)).toEqual({
      stockTotal: 8,
      reservedStock: 0,
    });
    expect(await contadores(orden.items[1].variantId)).toEqual({
      stockTotal: 3,
      reservedStock: 0,
    });
  });

  test("el motivo general es obligatorio", async () => {
    const ana = await unComprador();
    const orden = await ordenVendida();

    comoSesion(ana.userId, "admin");
    // Sin el esquema, el NOT NULL de `returns.reason` daría un error genérico.
    const r = await recordReturn({
      orderNumber: orden.numero,
      reason: "   ",
      items: [
        { itemId: orden.items[0].orderItemId, quantity: 1, restocks: true },
      ],
    });

    expect(r).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(await orderReturns(orden.numero)).toHaveLength(0);
  });

  test("sin ningún renglón elegido no hay devolución", async () => {
    const ana = await unComprador();
    const orden = await ordenVendida();

    comoSesion(ana.userId, "admin");
    expect(
      await recordReturn({
        orderNumber: orden.numero,
        reason: "Se arrepintió",
        items: [],
      }),
    ).toMatchObject({ ok: false, code: "VALIDATION" });
  });

  test("sobre una orden activa no se devuelve: se edita o se cancela", async () => {
    const ana = await unComprador();
    const { variantId } = await unaVariante({ total: 10, reservado: 4 });
    const { orderId } = await unaOrdenActiva([{ variantId, quantity: 4 }]);
    const [renglon] = await renglonesDeLaOrden(orderId);

    comoSesion(ana.userId, "admin");
    expect(
      await recordReturn({
        orderNumber: await numeroDe(orderId),
        reason: "Se arrepintió",
        items: [{ itemId: renglon.id, quantity: 1, restocks: true }],
      }),
    ).toMatchObject({ ok: false, code: "INVALID_ORDER_STATE" });
  });

  test("no se devuelve más de lo vendido, y no queda nada a medias", async () => {
    const ana = await unComprador();
    const orden = await ordenVendida([{ total: 10, cantidad: 4 }]);

    comoSesion(ana.userId, "admin");
    const r = await recordReturn({
      orderNumber: orden.numero,
      reason: "Devolvió de más",
      items: [
        { itemId: orden.items[0].orderItemId, quantity: 5, restocks: true },
      ],
    });

    expect(r).toMatchObject({ ok: false, code: "RETURN_EXCEEDS_SOLD" });
    // El mensaje dice cuántas se vendieron, que es lo que la pantalla muestra.
    expect(r).toMatchObject({ message: expect.stringContaining("4") });
    expect(await contadores(orden.items[0].variantId)).toEqual({
      stockTotal: 6,
      reservedStock: 0,
    });
    expect(await orderReturns(orden.numero)).toHaveLength(0);
  });

  test("dos devoluciones parciales suman contra el mismo tope", async () => {
    const ana = await unComprador();
    const orden = await ordenVendida([{ total: 10, cantidad: 4 }]);

    comoSesion(ana.userId, "admin");
    const devolver = (cantidad: number) =>
      recordReturn({
        orderNumber: orden.numero,
        reason: "De a poco",
        items: [
          {
            itemId: orden.items[0].orderItemId,
            quantity: cantidad,
            restocks: true,
          },
        ],
      });

    expect(await devolver(3)).toMatchObject({ ok: true });
    // Quedaba una: pedir dos se pasa del tope.
    expect(await devolver(2)).toMatchObject({
      ok: false,
      code: "RETURN_EXCEEDS_SOLD",
    });
    expect(await devolver(1)).toMatchObject({ ok: true });
  });
});

describe("anular (RF-25)", () => {
  test("revierte lo repuesto, guarda el motivo y libera el cupo", async () => {
    const ana = await unComprador();
    const orden = await ordenVendida([{ total: 10, cantidad: 4 }]);

    comoSesion(ana.userId, "admin");
    await recordReturn({
      orderNumber: orden.numero,
      reason: "Me confundí de producto",
      items: [
        { itemId: orden.items[0].orderItemId, quantity: 4, restocks: true },
      ],
    });
    const [devolucion] = await orderReturns(orden.numero);

    const r = await voidReturn({
      returnId: devolucion.id,
      reason: "Era de otra orden",
    });
    expect(r).toMatchObject({ ok: true });

    // Vuelve a 6: la reposición sale del stock.
    expect(await contadores(orden.items[0].variantId)).toEqual({
      stockTotal: 6,
      reservedStock: 0,
    });

    const [anulada] = await orderReturns(orden.numero);
    expect(anulada).toMatchObject({
      status: "anulada",
      voidReason: "Era de otra orden",
    });
    expect(anulada.voidedAt).not.toBeNull();

    // El cupo quedó libre: RF-25, «se anula y se vuelve a cargar».
    expect(
      await recordReturn({
        orderNumber: orden.numero,
        reason: "Ahora sí",
        items: [
          { itemId: orden.items[0].orderItemId, quantity: 4, restocks: true },
        ],
      }),
    ).toMatchObject({ ok: true });
  });

  test("una anulada no se vuelve a anular", async () => {
    const ana = await unComprador();
    const orden = await ordenVendida();

    comoSesion(ana.userId, "admin");
    await recordReturn({
      orderNumber: orden.numero,
      reason: "Se arrepintió",
      items: [
        { itemId: orden.items[0].orderItemId, quantity: 1, restocks: true },
      ],
    });
    const [devolucion] = await orderReturns(orden.numero);

    expect(
      await voidReturn({ returnId: devolucion.id, reason: "Error" }),
    ).toMatchObject({ ok: true });

    // Dos pestañas abiertas, o dos clics: el stock no sale dos veces.
    expect(
      await voidReturn({ returnId: devolucion.id, reason: "Error" }),
    ).toMatchObject({ ok: false, code: "INVALID_ORDER_STATE" });

    expect(await contadores(orden.items[0].variantId)).toEqual({
      stockTotal: 6,
      reservedStock: 0,
    });
  });

  test("el motivo de la anulación es obligatorio, y sin sesión no se anula", async () => {
    const ana = await unComprador();
    const orden = await ordenVendida();

    comoSesion(ana.userId, "admin");
    await recordReturn({
      orderNumber: orden.numero,
      reason: "Se arrepintió",
      items: [
        { itemId: orden.items[0].orderItemId, quantity: 1, restocks: true },
      ],
    });
    const [devolucion] = await orderReturns(orden.numero);

    expect(
      await voidReturn({ returnId: devolucion.id, reason: "  " }),
    ).toMatchObject({ ok: false, code: "VALIDATION" });

    sesion.actual = null;
    expect(
      await voidReturn({ returnId: devolucion.id, reason: "Error" }),
    ).toMatchObject({ ok: false, code: "FORBIDDEN" });

    // Sigue registrada: ninguno de los dos rechazos la tocó.
    expect((await orderReturns(orden.numero))[0].status).toBe("registrada");
  });
});

describe("lo que la pantalla lee", () => {
  test("lo ya devuelto por renglón no cuenta las anuladas", async () => {
    const ana = await unComprador();
    const orden = await ordenVendida([{ total: 10, cantidad: 4 }]);
    const itemId = orden.items[0].orderItemId;

    comoSesion(ana.userId, "admin");
    await recordReturn({
      orderNumber: orden.numero,
      reason: "Una",
      items: [{ itemId, quantity: 1, restocks: true }],
    });
    await recordReturn({
      orderNumber: orden.numero,
      reason: "Otra",
      items: [{ itemId, quantity: 2, restocks: true }],
    });

    const devoluciones = await orderReturns(orden.numero);
    expect(returnedByItem(devoluciones).get(itemId)).toBe(3);

    // Mismo criterio que el dominio: solo cuenta `status = 'registrada'`.
    const laDeDos = devoluciones.find((d) => d.units === 2)!;
    await voidReturn({ returnId: laDeDos.id, reason: "Error" });

    expect(returnedByItem(await orderReturns(orden.numero)).get(itemId)).toBe(
      1,
    );
  });

  test("el listado filtra por reposición y por estado", async () => {
    const ana = await unComprador();
    const orden = await ordenVendida([
      { total: 10, cantidad: 4 },
      { total: 5, cantidad: 2 },
    ]);

    comoSesion(ana.userId, "admin");
    await recordReturn({
      orderNumber: orden.numero,
      reason: "Vuelve al stock",
      items: [
        { itemId: orden.items[0].orderItemId, quantity: 1, restocks: true },
      ],
    });
    await recordReturn({
      orderNumber: orden.numero,
      reason: "Rota",
      items: [
        { itemId: orden.items[1].orderItemId, quantity: 1, restocks: false },
      ],
    });

    // Solo las de esta orden: la base de pruebas arrastra devoluciones de
    // corridas anteriores.
    const deEstaOrden = async (filtros: Partial<typeof EMPTY_FILTERS> = {}) =>
      (await listReturns({ ...EMPTY_FILTERS, ...filtros })).returns
        .filter((d) => d.orderNumber === orden.numero)
        .map((d) => d.reason);

    const todas = await listReturns(EMPTY_FILTERS);
    const mias = todas.returns.filter((d) => d.orderNumber === orden.numero);
    expect(mias).toHaveLength(2);
    // RF-25 pide la orden y el comprador en el listado.
    expect(mias[0]).toMatchObject({
      orderNumber: orden.numero,
      customerName: "Cliente de prueba",
    });

    expect(await deEstaOrden({ restock: "con" })).toEqual(["Vuelve al stock"]);
    expect(await deEstaOrden({ restock: "sin" })).toEqual(["Rota"]);

    const laQueRepone = mias.find((d) => d.reason === "Vuelve al stock")!;
    await voidReturn({ returnId: laQueRepone.id, reason: "Error" });

    expect(await deEstaOrden({ status: "registradas" })).toEqual(["Rota"]);
    expect(await deEstaOrden({ status: "anuladas" })).toEqual([
      "Vuelve al stock",
    ]);
  });

  test("el rango de fechas deja afuera lo que no entra", async () => {
    const ana = await unComprador();
    const orden = await ordenVendida();

    comoSesion(ana.userId, "admin");
    await recordReturn({
      orderNumber: orden.numero,
      reason: "De hoy",
      items: [
        { itemId: orden.items[0].orderItemId, quantity: 1, restocks: true },
      ],
    });

    // El día va en la zona de la tienda, no en UTC: el filtro usa `AT TIME
    // ZONE`, y con `toISOString()` de 21 a 24 sería el día siguiente.
    const hoy = new Intl.DateTimeFormat("en-CA", {
      timeZone: TIME_ZONE,
    }).format(new Date());
    const enElRango = async (desde: string, hasta: string) =>
      (
        await listReturns({ ...EMPTY_FILTERS, from: desde, to: hasta })
      ).returns.filter((d) => d.orderNumber === orden.numero);

    // El día de `hasta` entra entero: sin eso, una devolución de las 22:00 se
    // perdería en su propio día.
    expect(await enElRango(hoy, hoy)).toHaveLength(1);
    expect(await enElRango("2020-01-01", "2020-01-31")).toHaveLength(0);
  });
});
