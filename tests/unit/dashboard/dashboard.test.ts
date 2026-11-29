import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test } from "vitest";

import { db } from "@/db";
import { money, subtract } from "@/lib/money";
import { readMonthSummary, readTodoCounts } from "@/modules/dashboard/queries";
import {
  cleanCatalog,
  createProduct,
  createVariant,
} from "@/tests/support/catalog";
import { cleanCustomers, createCustomer } from "@/tests/support/customers";
import { cleanOrders, createActiveOrder } from "@/tests/support/orders";

/**
 * Todo se mide contra lo que ya había: estas lecturas cuentan la tienda
 * entera, así que se prueba la diferencia que produce cada escenario.
 */

const THRESHOLD = 3;

const colors: string[] = [];

afterEach(async () => {
  await cleanOrders();
  await cleanCustomers();
  await cleanCatalog();
  for (const id of colors.splice(0)) {
    await db.execute(sql`DELETE FROM colors WHERE id = ${id}`);
  }
});

/**
 * Un color propio y no uno sembrado: sin colores en la base no se insertaría
 * ninguna variante y el escenario sería otro sin que el test lo dijera.
 */
async function createColor(): Promise<string> {
  const suffix = randomUUID().slice(0, 8);
  const [color] = await db.execute<{ id: string }>(sql`
    INSERT INTO colors (name, slug, hex_code)
    VALUES (${`Prueba ${suffix}`}, ${`prueba-${suffix}`}, '#123456')
    RETURNING id`);
  colors.push(color.id);
  return color.id;
}

/** Una orden `finalizada` con un ítem, finalizada en el instante que se pida. */
async function createFinalizedOrder(options: {
  variantId: string;
  quantity: number;
  price: string;
  finalizedAt?: "ahora" | "el mes pasado";
}): Promise<string> {
  const when =
    options.finalizedAt === "el mes pasado"
      ? sql`now() - interval '1 month' - interval '3 days'`
      : sql`now()`;

  const { orderId } = await createActiveOrder([
    {
      variantId: options.variantId,
      quantity: options.quantity,
      unitPrice: options.price,
    },
  ]);

  await db.execute(sql`
    UPDATE orders
       SET status = 'finalizada',
           finalized_at = ${when},
           total = (SELECT sum(subtotal) FROM order_items WHERE order_id = ${orderId})
     WHERE id = ${orderId}`);

  return orderId;
}

/** Una devolución registrada de `cantidad` unidades del único ítem de la orden. */
async function createReturn(
  orderId: string,
  quantity: number,
  options: {
    voided?: boolean;
    recordedAt?: "ahora" | "el mes pasado";
  } = {},
): Promise<void> {
  const when =
    options.recordedAt === "el mes pasado"
      ? sql`now() - interval '1 month' - interval '3 days'`
      : sql`now()`;

  const [returnRow] = await db.execute<{ id: string }>(sql`
    INSERT INTO returns (order_id, status, reason, created_at)
    VALUES (${orderId}, ${options.voided ? "anulada" : "registrada"},
            'No le gustó', ${when})
    RETURNING id`);

  await db.execute(sql`
    INSERT INTO return_items (return_id, order_item_id, quantity, restocks)
    SELECT ${returnRow.id}, id, ${quantity}, true
      FROM order_items WHERE order_id = ${orderId} LIMIT 1`);
}

describe("lo que hay para hacer (RF-14)", () => {
  test("cuenta las órdenes activas, y no las finalizadas ni las canceladas", async () => {
    const before = await readTodoCounts(THRESHOLD);
    const { variantId } = await createVariant({ total: 50 });

    await createActiveOrder([{ variantId, quantity: 1 }]);
    await createActiveOrder([{ variantId, quantity: 1 }]);
    const finalized = await createActiveOrder([{ variantId, quantity: 1 }]);
    await db.execute(sql`
      UPDATE orders SET status = 'finalizada', finalized_at = now()
       WHERE id = ${finalized.orderId}`);

    const now = await readTodoCounts(THRESHOLD);
    expect(now.activeOrders).toBe(before.activeOrders + 2);
  });

  test("el stock se suma por producto, no por variante", async () => {
    const before = await readTodoCounts(THRESHOLD);

    // Un color agotado y otro con diez: variante por variante aparecería
    // como sin stock.
    const productId = await createProduct();
    await db.execute(sql`
      INSERT INTO product_variants (product_id, color_id, stock_total)
      VALUES (${productId}, ${await createColor()}, 0),
             (${productId}, ${await createColor()}, 10)`);

    const now = await readTodoCounts(THRESHOLD);
    expect(now.toRestock).toBe(before.toRestock);
    expect(now.outOfStock).toBe(before.outOfStock);
  });

  test("lo reservado no está disponible: cuenta para reponer", async () => {
    const before = await readTodoCounts(THRESHOLD);

    // Diez con nueve reservadas son una disponible: el tablero mira lo mismo
    // que el listado.
    await createVariant({ total: 10, reserved: 9 });

    const now = await readTodoCounts(THRESHOLD);
    expect(now.toRestock).toBe(before.toRestock + 1);
    expect(now.outOfStock).toBe(before.outOfStock);
  });

  test("el que está en cero se cuenta en los dos números", async () => {
    const before = await readTodoCounts(THRESHOLD);
    await createVariant({ total: 0 });

    // «Sin stock» es un subconjunto de «para reponer», no otra lista.
    const now = await readTodoCounts(THRESHOLD);
    expect(now.toRestock).toBe(before.toRestock + 1);
    expect(now.outOfStock).toBe(before.outOfStock + 1);
  });

  test("el que tiene de sobra no aparece", async () => {
    const before = await readTodoCounts(THRESHOLD);
    await createVariant({ total: THRESHOLD + 1 });

    const now = await readTodoCounts(THRESHOLD);
    expect(now.toRestock).toBe(before.toRestock);
  });

  test("un producto apagado no es trabajo de hoy", async () => {
    const before = await readTodoCounts(THRESHOLD);
    const { productId } = await createVariant({ total: 0 });
    await db.execute(sql`
      UPDATE products SET is_active = false WHERE id = ${productId}`);

    // El enlace lleva al listado con este mismo filtro: el número y lo que se
    // abre tienen que coincidir.
    const now = await readTodoCounts(THRESHOLD);
    expect(now.toRestock).toBe(before.toRestock);
    expect(now.outOfStock).toBe(before.outOfStock);
  });

  test("las bajas pedidas son las que nadie ejecutó", async () => {
    const before = await readTodoCounts(THRESHOLD);
    const customer = await createCustomer();
    await db.execute(sql`
      UPDATE user_profiles
         SET closure_requested_at = now(), closure_reason = 'Chau'
       WHERE id = ${customer.userId}`);

    expect((await readTodoCounts(THRESHOLD)).closureRequests).toBe(
      before.closureRequests + 1,
    );

    await db.execute(sql`
      UPDATE user_profiles SET closed_at = now() WHERE id = ${customer.userId}`);
    expect((await readTodoCounts(THRESHOLD)).closureRequests).toBe(
      before.closureRequests,
    );
  });
});

describe("cómo viene el mes (RF-14 sobre RF-28)", () => {
  test("suma las finalizadas del mes y nada más", async () => {
    const before = await readMonthSummary();
    const { variantId } = await createVariant({ total: 100 });

    await createFinalizedOrder({ variantId, quantity: 2, price: "1500.00" });
    // Activa: todavía puede cancelarse.
    await createActiveOrder([{ variantId, quantity: 5 }]);
    const cancelled = await createActiveOrder([{ variantId, quantity: 5 }]);
    await db.execute(sql`
      UPDATE orders SET status = 'cancelada', cancelled_at = now()
       WHERE id = ${cancelled.orderId}`);

    const now = await readMonthSummary();
    expect(subtract(now.sold, before.sold)).toBe(money("3000.00"));
    expect(now.orders).toBe(before.orders + 1);
  });

  test("lo finalizado el mes pasado no entra", async () => {
    const before = await readMonthSummary();
    const { variantId } = await createVariant({ total: 100 });

    await createFinalizedOrder({
      variantId,
      quantity: 1,
      price: "9999.00",
      finalizedAt: "el mes pasado",
    });

    // El corte es por `finalized_at`: la venta ocurre cuando se entrega.
    const now = await readMonthSummary();
    expect(subtract(now.sold, before.sold)).toBe(money("0"));
    expect(now.orders).toBe(before.orders);
  });

  test("las devoluciones restan, y las anuladas no", async () => {
    const before = await readMonthSummary();
    const { variantId } = await createVariant({ total: 100 });

    const order = await createFinalizedOrder({
      variantId,
      quantity: 4,
      price: "1000.00",
    });
    await createReturn(order, 1);
    await createReturn(order, 2, { voided: true });

    // La anulada es una devolución que no ocurrió: restarla descontaría dos
    // veces lo mismo.
    const now = await readMonthSummary();
    expect(subtract(now.sold, before.sold)).toBe(money("3000.00"));
    // Restan del vendido, no de la cantidad de órdenes: la venta existió.
    expect(now.orders).toBe(before.orders + 1);
  });

  test("la devolución del mes pasado no resta de éste", async () => {
    const before = await readMonthSummary();
    const { variantId } = await createVariant({ total: 100 });

    const order = await createFinalizedOrder({
      variantId,
      quantity: 2,
      price: "1000.00",
    });
    await createReturn(order, 1, { recordedAt: "el mes pasado" });

    // RF-28: restan en el período en que se registraron.
    const now = await readMonthSummary();
    expect(subtract(now.sold, before.sold)).toBe(money("2000.00"));
  });

  test("cuenta los productos activos, y no los apagados", async () => {
    const before = await readMonthSummary();
    await createVariant({ total: 5 });
    const inactive = await createVariant({ total: 5 });
    await db.execute(sql`
      UPDATE products SET is_active = false WHERE id = ${inactive.productId}`);

    expect((await readMonthSummary()).activeProducts).toBe(
      before.activeProducts + 1,
    );
  });

  test("el `desde` del enlace es el 1° del mes, en la zona del negocio", async () => {
    const { from } = await readMonthSummary();

    // Es el `?desde=` del listado de órdenes: si no coincidiera con el corte
    // de la consulta, el tablero y el listado dirían números distintos.
    expect(from).toMatch(/^\d{4}-\d{2}-01$/);

    const [row] = await db.execute<{ today: string }>(sql`
      SELECT to_char(now() AT TIME ZONE 'America/Argentina/Buenos_Aires',
                     'YYYY-MM') AS today`);
    expect(from.slice(0, 7)).toBe(row.today);
  });
});
