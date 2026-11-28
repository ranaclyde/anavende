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
 * Editar una orden activa desde el panel (RF-22 · TS §8.1). La lógica de
 * quitar y reducir se prueba en `editar.test.ts`; acá, el envoltorio: permisos,
 * número de la URL y la confirmación de «quitar el último». Sesión simulada,
 * base de verdad.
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

const {
  addOrderItem,
  increaseItemQuantity,
  removeOrderItem,
  decreaseItemQuantity,
} = await import("@/modules/orders/actions-admin");
const { createOrderFromCart } = await import("@/modules/orders/create");
const { finalizeOrder } = await import("@/modules/orders/statuses");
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

/**
 * Una orden con los renglones que se pidan, cada uno sobre su propia variante.
 * Devuelve el número —que es lo que viaja en la URL— y los ids de renglón.
 */
async function unaOrdenDe(
  comprador: Comprador,
  renglones: { stock: number; cantidad: number }[],
): Promise<{
  numero: number;
  orderId: string;
  variantes: string[];
  items: string[];
}> {
  const variantes: string[] = [];
  const esperado = [];

  for (const r of renglones) {
    const { variantId } = await unaVariante({ total: r.stock });
    variantes.push(variantId);
    await agregarAlCarrito(comprador.cartId, variantId, r.cantidad);
    esperado.push({ variantId, unitPrice: "1000.00", quantity: r.cantidad });
  }

  const { orderId, orderNumber } = await createOrderFromCart({
    userId: comprador.userId,
    idempotencyKey: randomUUID(),
    delivery: { kind: "retiro" },
    customerName: "Rosa Pereyra",
    customerEmail: "rosa@ejemplo.test",
    customerPhone: "+5492920111111",
    expected: esperado,
  });

  // Emparejados con su variante y no por orden: `created_at` es el instante
  // de la transacción, así que empatan y el desempate por UUID es azaroso.
  const filas = [
    ...(await db.execute<{ id: string; variantId: string }>(sql`
      SELECT id, variant_id AS "variantId"
        FROM order_items WHERE order_id = ${orderId}`)),
  ];
  const items = variantes.map((v) => filas.find((f) => f.variantId === v)!.id);

  return { numero: orderNumber, orderId, variantes, items };
}

describe("quién puede editar", () => {
  test("sin sesión no se edita nada", async () => {
    const comprador = await unComprador();
    const orden = await unaOrdenDe(comprador, [{ stock: 10, cantidad: 2 }]);

    const r = await removeOrderItem({
      orderNumber: orden.numero,
      itemId: orden.items[0],
    });

    expect(r).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect(await contadores(orden.variantes[0])).toMatchObject({
      reservedStock: 2,
    });
  });

  test("un comprador tampoco, aunque la orden sea suya", async () => {
    const comprador = await unComprador();
    const orden = await unaOrdenDe(comprador, [{ stock: 10, cantidad: 2 }]);

    comoSesion(comprador.userId, "customer");
    const r = await decreaseItemQuantity({
      orderNumber: orden.numero,
      itemId: orden.items[0],
      quantity: 1,
    });

    // El comprador cancela la suya entera (RF-23) o nada.
    expect(r).toMatchObject({ ok: false, code: "FORBIDDEN" });
  });
});

describe("quitar un renglón (RF-22)", () => {
  test("libera la reserva, recalcula el total y queda quién lo hizo", async () => {
    const comprador = await unComprador();
    const ana = await unComprador();
    const orden = await unaOrdenDe(comprador, [
      { stock: 10, cantidad: 2 },
      { stock: 10, cantidad: 3 },
    ]);

    comoSesion(ana.userId, "admin");
    const r = await removeOrderItem({
      orderNumber: orden.numero,
      itemId: orden.items[0],
    });

    expect(r).toEqual({ ok: true, data: { orderCancelled: false } });
    expect(await contadores(orden.variantes[0])).toEqual({
      stockTotal: 10,
      reservedStock: 0,
    });
    expect(await contadores(orden.variantes[1])).toMatchObject({
      reservedStock: 3,
    });

    const quedo = (await readAdminOrder(orden.numero))!;
    expect(quedo.items).toHaveLength(1);
    expect(quedo.total).toBe("3000.00");

    // RF-22 pide que el cambio quede registrado, y el autor es lo que
    // distingue esto de un arrepentimiento del comprador (RF-23).
    const filas = await historial(orden.orderId);
    expect(filas.at(-1)).toMatchObject({
      fromStatus: "activa",
      toStatus: "activa",
      actorUserId: ana.userId,
    });
  });

  test("el número de la URL tiene que llevar a SU orden", async () => {
    const comprador = await unComprador();
    const ana = await unComprador();
    const mia = await unaOrdenDe(comprador, [{ stock: 10, cantidad: 2 }]);
    const ajena = await unaOrdenDe(comprador, [{ stock: 10, cantidad: 4 }]);

    comoSesion(ana.userId, "admin");

    // Un renglón que existe, pero de otra orden. Sin el `order_id` en el
    // WHERE de `edit.ts`, esto editaría la otra orden.
    const r = await removeOrderItem({
      orderNumber: mia.numero,
      itemId: ajena.items[0],
    });
    expect(r).toMatchObject({ ok: false, code: "NOT_FOUND" });
    expect(await contadores(ajena.variantes[0])).toMatchObject({
      reservedStock: 4,
    });

    const inventada = await removeOrderItem({
      orderNumber: 999_999_999,
      itemId: mia.items[0],
    });
    expect(inventada).toMatchObject({ ok: false, code: "NOT_FOUND" });
  });

  test("quitar el único pide confirmación, y confirmando cancela la orden", async () => {
    const comprador = await unComprador();
    const ana = await unComprador();
    const orden = await unaOrdenDe(comprador, [{ stock: 10, cantidad: 2 }]);

    comoSesion(ana.userId, "admin");

    // Sin la confirmación explícita de RF-22 no pasa nada, y se avisa por qué.
    const sinConfirmar = await removeOrderItem({
      orderNumber: orden.numero,
      itemId: orden.items[0],
    });
    expect(sinConfirmar).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(sinConfirmar).toMatchObject({
      details: { cancelsOrder: true },
    });
    expect(await contadores(orden.variantes[0])).toMatchObject({
      reservedStock: 2,
    });

    const confirmando = await removeOrderItem({
      orderNumber: orden.numero,
      itemId: orden.items[0],
      cancelIfLast: true,
    });
    expect(confirmando).toEqual({ ok: true, data: { orderCancelled: true } });

    const quedo = (await readAdminOrder(orden.numero))!;
    expect(quedo.status).toBe("cancelada");
    expect(quedo.items).toEqual([]);
    expect(quedo.total).toBe("0.00");
    // La reserva se soltó UNA vez, no dos: quitar el renglón y cancelar la
    // orden son dos pasos que podrían liberar lo mismo (`edit.ts`).
    expect(await contadores(orden.variantes[0])).toEqual({
      stockTotal: 10,
      reservedStock: 0,
    });
  });
});

describe("bajar la cantidad (RF-22)", () => {
  test("libera sólo la diferencia", async () => {
    const comprador = await unComprador();
    const ana = await unComprador();
    const orden = await unaOrdenDe(comprador, [{ stock: 10, cantidad: 5 }]);

    comoSesion(ana.userId, "admin");
    const r = await decreaseItemQuantity({
      orderNumber: orden.numero,
      itemId: orden.items[0],
      quantity: 2,
    });

    expect(r).toEqual({ ok: true, data: { quantity: 2 } });
    expect(await contadores(orden.variantes[0])).toEqual({
      stockTotal: 10,
      reservedStock: 2,
    });

    const quedo = (await readAdminOrder(orden.numero))!;
    expect(quedo.items[0].quantity).toBe(2);
    expect(quedo.total).toBe("2000.00");
    expect(quedo.units).toBe(2);
  });

  test("subir la cantidad no se puede desde acá", async () => {
    const comprador = await unComprador();
    const ana = await unComprador();
    const orden = await unaOrdenDe(comprador, [{ stock: 10, cantidad: 2 }]);

    comoSesion(ana.userId, "admin");
    const r = await decreaseItemQuantity({
      orderNumber: orden.numero,
      itemId: orden.items[0],
      quantity: 5,
    });

    // Agregar unidades habría que reservarlas, y puede no haber stock.
    expect(r).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(await contadores(orden.variantes[0])).toMatchObject({
      reservedStock: 2,
    });
  });

  test("cero no es «bajar»: el esquema lo rechaza antes de llegar al dominio", async () => {
    const comprador = await unComprador();
    const ana = await unComprador();
    const orden = await unaOrdenDe(comprador, [{ stock: 10, cantidad: 2 }]);

    comoSesion(ana.userId, "admin");
    // Bajar a cero es quitar, y quitar puede cancelar: colarse por un cero
    // sería cancelar sin preguntar.
    const r = await decreaseItemQuantity({
      orderNumber: orden.numero,
      itemId: orden.items[0],
      quantity: 0,
    });
    expect(r).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(await contadores(orden.variantes[0])).toMatchObject({
      reservedStock: 2,
    });
  });
});

describe("sólo las activas", () => {
  test("una finalizada no se edita, y el stock ya vendido no se toca", async () => {
    const comprador = await unComprador();
    const ana = await unComprador();
    const orden = await unaOrdenDe(comprador, [{ stock: 10, cantidad: 3 }]);

    await db.transaction((tx) => finalizeOrder(tx, { orderId: orden.orderId }));
    // Finalizar descontó el stock real y soltó la reserva (§8.1).
    expect(await contadores(orden.variantes[0])).toEqual({
      stockTotal: 7,
      reservedStock: 0,
    });

    comoSesion(ana.userId, "admin");
    const quitar = await removeOrderItem({
      orderNumber: orden.numero,
      itemId: orden.items[0],
    });
    const bajar = await decreaseItemQuantity({
      orderNumber: orden.numero,
      itemId: orden.items[0],
      quantity: 1,
    });

    expect(quitar).toMatchObject({ ok: false, code: "INVALID_ORDER_STATE" });
    expect(bajar).toMatchObject({ ok: false, code: "INVALID_ORDER_STATE" });
    // Sin el `FOR UPDATE` de `edit.ts`, esto habría soltado una reserva que
    // la venta ya consumió y el libro dejaría de cuadrar.
    expect(await contadores(orden.variantes[0])).toEqual({
      stockTotal: 7,
      reservedStock: 0,
    });
  });
});

describe("el impacto en el stock que ve la pantalla", () => {
  test("cada renglón trae el disponible de hoy, y sube al soltar la reserva", async () => {
    const comprador = await unComprador();
    const ana = await unComprador();
    const orden = await unaOrdenDe(comprador, [{ stock: 10, cantidad: 4 }]);

    // 10 en la caja menos 4 reservadas por esta misma orden.
    const antes = (await readAdminOrder(orden.numero))!;
    expect(antes.items[0].available).toBe(6);

    comoSesion(ana.userId, "admin");
    await decreaseItemQuantity({
      orderNumber: orden.numero,
      itemId: orden.items[0],
      quantity: 1,
    });

    // Es el número que el diálogo promete antes de confirmar: 6 → 9.
    const despues = (await readAdminOrder(orden.numero))!;
    expect(despues.items[0].available).toBe(9);
  });

  test("una variante borrada deja el renglón sin disponible, no en cero", async () => {
    const comprador = await unComprador();
    const orden = await unaOrdenDe(comprador, [{ stock: 10, cantidad: 2 }]);

    // §5.6: la variante se va y el snapshot sobrevive con `variant_id` NULL.
    await db.execute(sql`
      DELETE FROM product_variants WHERE id = ${orden.variantes[0]}`);

    const quedo = (await readAdminOrder(orden.numero))!;
    // Cero diría «no queda ninguna»; `null` dice «no hay contador que mover»,
    // que es lo que el diálogo tiene que explicar.
    expect(quedo.items[0].available).toBeNull();
    expect(quedo.items[0].name).toBeTruthy();
  });
});

describe("sumar desde el panel (RF-22, F7.2a)", () => {
  test("ni el anónimo ni el comprador suben nada", async () => {
    const comprador = await unComprador();
    const orden = await unaOrdenDe(comprador, [{ stock: 10, cantidad: 2 }]);

    expect(
      await increaseItemQuantity({
        orderNumber: orden.numero,
        itemId: orden.items[0],
        quantity: 5,
      }),
    ).toMatchObject({ ok: false, code: "FORBIDDEN" });

    // Ni siquiera sobre su propia orden: lo suyo es cancelarla entera.
    comoSesion(comprador.userId, "customer");
    expect(
      await addOrderItem({
        orderNumber: orden.numero,
        variantId: orden.variantes[0],
        quantity: 1,
      }),
    ).toMatchObject({ ok: false, code: "FORBIDDEN" });

    expect(await contadores(orden.variantes[0])).toMatchObject({
      reservedStock: 2,
    });
  });

  test("subir la cantidad reserva la diferencia", async () => {
    const comprador = await unComprador();
    const ana = await unComprador();
    const orden = await unaOrdenDe(comprador, [{ stock: 10, cantidad: 2 }]);

    comoSesion(ana.userId, "admin");
    const r = await increaseItemQuantity({
      orderNumber: orden.numero,
      itemId: orden.items[0],
      quantity: 5,
    });

    expect(r).toEqual({ ok: true, data: { quantity: 5 } });
    expect(await contadores(orden.variantes[0])).toEqual({
      stockTotal: 10,
      reservedStock: 5,
    });
    // Y el disponible que va a ver el próximo diálogo bajó igual: 8 → 5.
    const quedo = (await readAdminOrder(orden.numero))!;
    expect(quedo.items[0].available).toBe(5);
  });

  test("agregar un producto que no estaba crea su renglón", async () => {
    const comprador = await unComprador();
    const ana = await unComprador();
    const orden = await unaOrdenDe(comprador, [{ stock: 10, cantidad: 2 }]);
    const { variantId } = await unaVariante({ total: 4 });

    comoSesion(ana.userId, "admin");
    const r = await addOrderItem({
      orderNumber: orden.numero,
      variantId,
      quantity: 3,
    });

    expect(r).toEqual({
      ok: true,
      data: { mergedIntoLine: false, quantity: 3 },
    });
    expect(await contadores(variantId)).toEqual({
      stockTotal: 4,
      reservedStock: 3,
    });
    expect((await readAdminOrder(orden.numero))!.items).toHaveLength(2);
  });

  test("agregar lo que ya está suma sobre su renglón", async () => {
    const comprador = await unComprador();
    const ana = await unComprador();
    const orden = await unaOrdenDe(comprador, [{ stock: 10, cantidad: 2 }]);

    comoSesion(ana.userId, "admin");
    const r = await addOrderItem({
      orderNumber: orden.numero,
      variantId: orden.variantes[0],
      quantity: 2,
    });

    expect(r).toEqual({
      ok: true,
      data: { mergedIntoLine: true, quantity: 4 },
    });
    const quedo = (await readAdminOrder(orden.numero))!;
    expect(quedo.items).toHaveLength(1);
    expect(quedo.items[0].quantity).toBe(4);
  });

  test("sin stock no se suma, y el mensaje dice cuántas quedan", async () => {
    const comprador = await unComprador();
    const ana = await unComprador();
    // 5 en total con 2 reservadas por esta orden: quedan 3.
    const orden = await unaOrdenDe(comprador, [{ stock: 5, cantidad: 2 }]);

    comoSesion(ana.userId, "admin");
    const r = await increaseItemQuantity({
      orderNumber: orden.numero,
      itemId: orden.items[0],
      quantity: 9,
    });

    expect(r).toMatchObject({ ok: false, code: "INSUFFICIENT_STOCK" });
    if (r.ok) return;
    // A diferencia de la manual (RF-24), acá la venta todavía no ocurrió.
    expect(r.message).toContain("3 unidades");
    expect(await contadores(orden.variantes[0])).toMatchObject({
      reservedStock: 2,
    });
  });

  test("el número de la URL tiene que llevar a SU orden", async () => {
    const comprador = await unComprador();
    const ana = await unComprador();
    const mia = await unaOrdenDe(comprador, [{ stock: 10, cantidad: 2 }]);
    const ajena = await unaOrdenDe(comprador, [{ stock: 10, cantidad: 4 }]);

    comoSesion(ana.userId, "admin");

    const cruzado = await increaseItemQuantity({
      orderNumber: mia.numero,
      itemId: ajena.items[0],
      quantity: 6,
    });
    expect(cruzado).toMatchObject({ ok: false, code: "NOT_FOUND" });
    expect(await contadores(ajena.variantes[0])).toMatchObject({
      reservedStock: 4,
    });

    const inventada = await addOrderItem({
      orderNumber: 999_999_999,
      variantId: mia.variantes[0],
      quantity: 1,
    });
    expect(inventada).toMatchObject({ ok: false, code: "NOT_FOUND" });
  });

  test("a una orden finalizada no se le suma (RF-13)", async () => {
    const comprador = await unComprador();
    const ana = await unComprador();
    const orden = await unaOrdenDe(comprador, [{ stock: 10, cantidad: 2 }]);
    await db.transaction((tx) => finalizeOrder(tx, { orderId: orden.orderId }));

    comoSesion(ana.userId, "admin");
    expect(
      await increaseItemQuantity({
        orderNumber: orden.numero,
        itemId: orden.items[0],
        quantity: 3,
      }),
    ).toMatchObject({ ok: false, code: "INVALID_ORDER_STATE" });
    expect(
      await addOrderItem({
        orderNumber: orden.numero,
        variantId: orden.variantes[0],
        quantity: 1,
      }),
    ).toMatchObject({ ok: false, code: "INVALID_ORDER_STATE" });
  });
});
