import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test } from "vitest";

import { db } from "@/db";
import { newActionKey } from "@/lib/action-key";
import { isDomainError } from "@/lib/errors";
import { insertManualOrder } from "@/modules/orders/manual";
import { readAdminOrder } from "@/modules/orders/queries-admin";
import {
  counters,
  cleanCatalog,
  stockMovements,
  createVariant,
} from "@/tests/support/catalog";
import { twoCompeting } from "@/tests/support/concurrency";
import { cleanCustomers, createCustomer } from "@/tests/support/customers";
import {
  readOrderStatus,
  statusHistory,
  cleanOrders,
} from "@/tests/support/orders";

/**
 * Alta de una orden manual, el dominio (RF-24 · TS §5.6, §8.1). La puerta y la
 * validación del formulario van en `admin-manual.test.ts`.
 */

/**
 * Las órdenes manuales sin cuenta no cuelgan de un usuario ni de un producto:
 * ni `cleanCustomers()` ni `cleanCatalog()` las borran, así que se anotan acá.
 */
const created: string[] = [];

async function create(data: Parameters<typeof insertManualOrder>[0]) {
  const order = await insertManualOrder(data);
  created.push(order.orderId);
  return order;
}

afterEach(async () => {
  for (const id of created.splice(0)) {
    await db.execute(sql`DELETE FROM orders WHERE id = ${id}`);
  }
  await cleanOrders();
  await cleanCustomers();
  await cleanCatalog();
});

/** Lo mínimo que pide una orden manual, para no repetirlo en cada test. */
function baseData(items: Parameters<typeof insertManualOrder>[0]["items"]) {
  return {
    idempotencyKey: newActionKey(),
    createdBy: null as unknown as string,
    userId: null,
    status: "finalizada" as const,
    customerName: "Rosa Pereyra",
    customerEmail: null,
    customerPhone: "+5492920111111",
    address: null,
    notes: null,
    items,
  };
}

describe("cómo nace la orden (RF-24, §8.1)", () => {
  test("finalizada descuenta el stock real y no toca la reserva", async () => {
    const ana = await createCustomer();
    const { variantId } = await createVariant({ total: 10 });

    const order = await create({
      ...baseData([{ variantId, quantity: 3, unitPrice: "1500.00" }]),
      createdBy: ana.userId,
      status: "finalizada",
    });

    // La venta ya ocurrió: el stock baja y no hay reserva de por medio.
    expect(await counters(variantId)).toEqual({
      stockTotal: 7,
      reservedStock: 0,
    });

    const after = await readOrderStatus(order.orderId);
    expect(after.status).toBe("finalizada");
    expect(after.finalizedAt).not.toBeNull();

    // Un solo asiento, y del tipo que cuadra el libro mayor (§5.8).
    const movements = await stockMovements(variantId);
    expect(movements).toHaveLength(1);
    expect(movements[0]).toMatchObject({ type: "venta", quantity: -3 });
  });

  test("activa reserva y deja el stock real donde estaba", async () => {
    const ana = await createCustomer();
    const { variantId } = await createVariant({ total: 10 });

    const order = await create({
      ...baseData([{ variantId, quantity: 4, unitPrice: "1500.00" }]),
      createdBy: ana.userId,
      status: "activa",
    });

    expect(await counters(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 4,
    });

    const after = await readOrderStatus(order.orderId);
    expect(after.status).toBe("activa");
    expect(after.finalizedAt).toBeNull();
  });

  test("el historial dice el estado en el que nació, sin inventarle un pasado", async () => {
    const ana = await createCustomer();
    const { variantId } = await createVariant({ total: 10 });

    const order = await create({
      ...baseData([{ variantId, quantity: 1, unitPrice: "1000.00" }]),
      createdBy: ana.userId,
      status: "finalizada",
    });

    // Una sola fila: la manual finalizada NUNCA estuvo activa, y escribir
    // `NULL → activa` + `activa → finalizada` sería contar algo que no pasó.
    const rows = await statusHistory(order.orderId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      fromStatus: null,
      toStatus: "finalizada",
      actorUserId: ana.userId,
    });
  });
});

describe("lo que la vendedora escribe (RF-24)", () => {
  test("el precio es el acordado, no el del catálogo, y el total sale de ahí", async () => {
    const ana = await createCustomer();
    // `createVariant` cuelga de un producto de $1000 (apoyo de catálogo).
    const one = await createVariant({ total: 10 });
    const other = await createVariant({ total: 10 });

    const order = await create({
      ...baseData([
        { variantId: one.variantId, quantity: 2, unitPrice: "1500.50" },
        // Bonificado: RF-24 no pide un mínimo.
        { variantId: other.variantId, quantity: 1, unitPrice: "0.00" },
      ]),
      createdBy: ana.userId,
    });

    const after = (await readAdminOrder(order.orderNumber))!;
    expect(after.total).toBe("3001.00");
    expect(after.items.map((i) => i.unitPrice).sort()).toEqual([
      "0.00",
      "1500.50",
    ]);
    // Y el snapshot del catálogo sí se copia: nombre, marca y color (RN-12).
    expect(after.items.every((i) => i.name.length > 0)).toBe(true);
  });

  test("la orden queda marcada como manual, con quién la cargó y sin cuenta", async () => {
    const ana = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });

    const order = await create({
      ...baseData([{ variantId, quantity: 1, unitPrice: "1000.00" }]),
      createdBy: ana.userId,
      customerName: "Alguien de la calle",
      customerEmail: null,
      customerPhone: "+5492920999999",
    });

    const [row] = await db.execute<{
      origin: string;
      userId: string | null;
      createdBy: string | null;
      email: string | null;
    }>(sql`
      SELECT origin, user_id AS "userId", created_by AS "createdBy",
             customer_email AS email
        FROM orders WHERE id = ${order.orderId}`);

    // `web_order_has_user` exige cuenta en las web y deja pasar éstas (§5.6).
    expect(row).toMatchObject({
      origin: "manual",
      userId: null,
      createdBy: ana.userId,
      email: null,
    });

    const after = (await readAdminOrder(order.orderNumber))!;
    expect(after.origin).toBe("manual");
    expect(after.account).toBeNull();
  });

  test("con cuenta asociada, la orden es del comprador", async () => {
    const ana = await createCustomer();
    const rosa = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });

    const order = await create({
      ...baseData([{ variantId, quantity: 1, unitPrice: "1000.00" }]),
      createdBy: ana.userId,
      userId: rosa.userId,
    });

    const after = (await readAdminOrder(order.orderNumber))!;
    expect(after.account?.id).toBe(rosa.userId);
  });

  test("el envío guarda la dirección y el retiro la deja en nulo", async () => {
    const ana = await createCustomer();
    const one = await createVariant({ total: 5 });
    const other = await createVariant({ total: 5 });

    const withShipping = await create({
      ...baseData([
        { variantId: one.variantId, quantity: 1, unitPrice: "1000.00" },
      ]),
      createdBy: ana.userId,
      address: {
        recipientName: "Rosa Pereyra",
        phone: "+5492920111111",
        street: "Av. Siempreviva",
        number: "742",
        apartment: null,
        notes: null,
        city: "Viedma",
        province: "Río Negro",
        postalCode: "8500",
      },
    });

    const withPickup = await create({
      ...baseData([
        { variantId: other.variantId, quantity: 1, unitPrice: "1000.00" },
      ]),
      createdBy: ana.userId,
    });

    // Sin columna de forma de entrega: la dirección ES el dato (§5.6).
    const shipping = (await readAdminOrder(withShipping.orderNumber))!;
    expect(shipping.shippingAddress?.city).toBe("Viedma");
    const pickup = (await readAdminOrder(withPickup.orderNumber))!;
    expect(pickup.shippingAddress).toBeNull();
  });
});

describe("el stock que no alcanza (RF-24, §5.4)", () => {
  test("finalizada puede dejar el total en negativo: es la discrepancia", async () => {
    const ana = await createCustomer();
    const { variantId } = await createVariant({ total: 2 });

    // Vendió 5 de 2: bloquearlo obligaría a mentirle al sistema; el −3 es la
    // señal que el panel destaca.
    const order = await create({
      ...baseData([{ variantId, quantity: 5, unitPrice: "1000.00" }]),
      createdBy: ana.userId,
      status: "finalizada",
    });

    expect(await counters(variantId)).toEqual({
      stockTotal: -3,
      reservedStock: 0,
    });
    expect((await readAdminOrder(order.orderNumber))!.status).toBe(
      "finalizada",
    );
  });

  test("activa no reserva lo que no existe, y lo explica", async () => {
    const ana = await createCustomer();
    const { variantId } = await createVariant({ total: 2 });

    const error = await insertManualOrder({
      ...baseData([{ variantId, quantity: 5, unitPrice: "1000.00" }]),
      createdBy: ana.userId,
      status: "activa",
    }).catch((e: unknown) => e);

    expect(isDomainError(error) && error.code).toBe("INSUFFICIENT_STOCK");
    // Las dos salidas reales, en el mensaje: no es un «no se puede» a secas.
    expect(String((error as Error).message)).toContain(
      "cargala como finalizada",
    );

    expect(await counters(variantId)).toEqual({
      stockTotal: 2,
      reservedStock: 0,
    });
    const [count] = await db.execute<{ n: number }>(sql`
      SELECT count(*)::int AS n FROM orders WHERE origin = 'manual'
         AND customer_phone = '+5492920111111'`);
    expect(count.n).toBe(0);
  });

  test("finalizada tampoco puede dejar comprometido lo que ya no está", async () => {
    const ana = await createCustomer();
    // 5 en total con 3 reservadas por órdenes activas: vender 3 dejaría 2
    // con 3 comprometidas, que es el estado que `reserved_within_total`
    // prohíbe mientras el total no sea negativo (§5.4).
    const { variantId } = await createVariant({ total: 5, reserved: 3 });

    const error = await insertManualOrder({
      ...baseData([{ variantId, quantity: 3, unitPrice: "1000.00" }]),
      createdBy: ana.userId,
      status: "finalizada",
    }).catch((e: unknown) => e);

    expect(isDomainError(error) && error.code).toBe("INSUFFICIENT_STOCK");
    expect(String((error as Error).message)).toContain("órdenes activas");
    expect(await counters(variantId)).toEqual({
      stockTotal: 5,
      reservedStock: 3,
    });
  });
});

describe("lo que no se puede cargar", () => {
  test("sin renglones no hay orden", async () => {
    const ana = await createCustomer();
    const error = await insertManualOrder({
      ...baseData([]),
      createdBy: ana.userId,
    }).catch((e: unknown) => e);

    expect(isDomainError(error) && error.code).toBe("VALIDATION");
  });

  test("una variante que ya no está en el catálogo corta todo", async () => {
    const ana = await createCustomer();
    const { variantId } = await createVariant({ total: 10 });

    const error = await insertManualOrder({
      ...baseData([
        { variantId, quantity: 1, unitPrice: "1000.00" },
        {
          variantId: "00000000-0000-0000-0000-000000000000",
          quantity: 1,
          unitPrice: "1000.00",
        },
      ]),
      createdBy: ana.userId,
    }).catch((e: unknown) => e);

    expect(isDomainError(error) && error.code).toBe("NOT_FOUND");
    expect(await counters(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 0,
    });
  });
});

describe("el reintento no crea otra orden (TS §8.5)", () => {
  test("la misma clave dos veces devuelve la misma orden", async () => {
    const ana = await createCustomer();
    const { variantId } = await createVariant({ total: 10 });
    const data = {
      ...baseData([{ variantId, quantity: 3, unitPrice: "1500.00" }]),
      createdBy: ana.userId,
      status: "activa" as const,
    };

    const first = await create(data);
    const second = await create(data);

    expect(first.alreadyExisted).toBe(false);
    expect(second).toEqual({ ...first, alreadyExisted: true });
    expect(await counters(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 3,
    });
  });

  test("dos claves son dos órdenes", async () => {
    const ana = await createCustomer();
    const { variantId } = await createVariant({ total: 10 });
    const items = [{ variantId, quantity: 1, unitPrice: "1000.00" }];

    const a = await create({ ...baseData(items), createdBy: ana.userId });
    const b = await create({ ...baseData(items), createdBy: ana.userId });

    expect(a.orderNumber).not.toBe(b.orderNumber);
  });

  test("si el primer intento falló, el reintento con la misma clave la crea", async () => {
    const ana = await createCustomer();
    const { variantId } = await createVariant({ total: 10 });
    const idempotencyKey = newActionKey();
    const line = { variantId, quantity: 1, unitPrice: "1000.00" };

    const error = await insertManualOrder({
      ...baseData([
        line,
        {
          variantId: "00000000-0000-0000-0000-000000000000",
          quantity: 1,
          unitPrice: "1000.00",
        },
      ]),
      idempotencyKey,
      createdBy: ana.userId,
    }).catch((e: unknown) => e);
    expect(isDomainError(error) && error.code).toBe("NOT_FOUND");

    const order = await create({
      ...baseData([line]),
      idempotencyKey,
      createdBy: ana.userId,
    });
    expect(order.alreadyExisted).toBe(false);
  });

  test("dos a la vez con la misma clave: una sola orden", async () => {
    const ana = await createCustomer();
    const { variantId } = await createVariant({ total: 10 });
    const data = {
      ...baseData([{ variantId, quantity: 2, unitPrice: "1000.00" }]),
      createdBy: ana.userId,
      status: "activa" as const,
    };

    const [a, b] = await twoCompeting(
      async (tx) => {
        await tx.execute(
          sql`SELECT 1 FROM product_variants WHERE id = ${variantId} FOR UPDATE`,
        );
      },
      () => create(data),
      () => create(data),
    );

    expect(a.status).toBe("fulfilled");
    expect(b.status).toBe("fulfilled");
    if (a.status !== "fulfilled" || b.status !== "fulfilled") return;
    expect(a.value.orderNumber).toBe(b.value.orderNumber);
    expect(await counters(variantId)).toMatchObject({ reservedStock: 2 });
  });
});
