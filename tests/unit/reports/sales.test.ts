import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test } from "vitest";

import { db } from "@/db";
import { sum } from "@/lib/money";
import {
  bestSellers,
  periodTotals,
  groupedSales,
  salesOverTime,
  webVersusManual,
} from "@/modules/reports/queries";
import { cleanCatalog, createVariant } from "@/tests/support/catalog";
import { cleanCustomers, createCustomer } from "@/tests/support/customers";
import { cleanOrders, createActiveOrder } from "@/tests/support/orders";

/**
 * Reportes de ventas (RF-28 · TS §15). Todo pasa en marzo de 2001, vacío en la
 * base de desarrollo: los reportes no filtran por dueño, y en un mes con ventas
 * los números dependerían de lo que quedó en la base.
 */

const MARCH = { from: "2001-03-01", to: "2001-03-31" };

afterEach(async () => {
  await cleanOrders();
  await cleanCustomers();
  await cleanCatalog();
});

/** Un instante de marzo de 2001, a las `hora` de acá. */
function at(day: number, time = "12:00"): string {
  return `2001-03-${String(day).padStart(2, "0")} ${time}-03`;
}

/**
 * Una orden con `items`, llevada al estado que se pida y en el día que se
 * pida. Web necesita un comprador (la base lo exige); manual no.
 */
async function createOrder(
  items: { variantId: string; quantity: number; price: string }[],
  options: {
    state?: "finalizada" | "activa" | "cancelada";
    when: string;
    origin?: "web" | "manual";
  },
): Promise<string> {
  const { orderId } = await createActiveOrder(
    items.map((i) => ({
      variantId: i.variantId,
      quantity: i.quantity,
      unitPrice: i.price,
    })),
  );
  const state = options.state ?? "finalizada";
  const user =
    options.origin === "web" ? (await createCustomer()).userId : null;

  await db.execute(sql`
    UPDATE orders
       SET status = ${state},
           origin = ${options.origin ?? "manual"},
           user_id = ${user},
           created_at = ${options.when}::timestamptz - interval '1 day',
           finalized_at = CASE WHEN ${state} = 'finalizada'
                               THEN ${options.when}::timestamptz END,
           cancelled_at = CASE WHEN ${state} = 'cancelada'
                               THEN ${options.when}::timestamptz END,
           total = (SELECT sum(subtotal) FROM order_items WHERE order_id = ${orderId})
     WHERE id = ${orderId}`);

  return orderId;
}

/** Devuelve `cantidad` unidades del primer renglón de la orden. */
async function createReturn(
  orderId: string,
  quantity: number,
  options: { when: string; voided?: boolean },
): Promise<void> {
  const [dev] = await db.execute<{ id: string }>(sql`
    INSERT INTO returns (order_id, status, reason, created_at)
    VALUES (${orderId}, ${options.voided ? "anulada" : "registrada"},
            'Vino fallado', ${options.when})
    RETURNING id`);
  await db.execute(sql`
    INSERT INTO return_items (return_id, order_item_id, quantity, restocks)
    SELECT ${dev.id}, id, ${quantity}, true
      FROM order_items WHERE order_id = ${orderId}
     ORDER BY created_at, id LIMIT 1`);
}

/** El nombre del producto y la marca de la variante, que crea el apoyo. */
async function names(variantId: string) {
  const [row] = await db.execute<{
    product: string;
    brand: string;
    category: string;
  }>(sql`
    SELECT p.name AS product, b.name AS brand, c.name AS category
      FROM product_variants v
      JOIN products p ON p.id = v.product_id
      JOIN brands b ON b.id = p.brand_id
      JOIN categories c ON c.id = p.category_id
     WHERE v.id = ${variantId}`);
  return row;
}

describe("totales del período (RF-28)", () => {
  test("solo cuentan las finalizadas", async () => {
    const { variantId } = await createVariant({ total: 50 });
    await createOrder([{ variantId, quantity: 2, price: "1000.00" }], {
      when: at(5),
    });
    await createOrder([{ variantId, quantity: 1, price: "999.00" }], {
      when: at(6),
      state: "activa",
    });
    await createOrder([{ variantId, quantity: 1, price: "999.00" }], {
      when: at(7),
      state: "cancelada",
    });

    expect(await periodTotals(MARCH)).toEqual({
      sold: "2000.00",
      returned: "0",
      orders: 1,
      units: 2,
      ticket: "2000.00",
    });
  });

  test("las devoluciones restan el día en que se registran, y las anuladas no", async () => {
    const { variantId } = await createVariant({ total: 50 });
    // Vendida en febrero, devuelta en marzo: resta en marzo.
    const februaryOrder = await createOrder(
      [{ variantId, quantity: 3, price: "500.00" }],
      { when: "2001-02-20 12:00-03" },
    );
    await createReturn(februaryOrder, 1, { when: at(10) });
    await createReturn(februaryOrder, 1, { when: at(11), voided: true });

    await createOrder([{ variantId, quantity: 2, price: "1000.00" }], {
      when: at(12),
    });

    const march = await periodTotals(MARCH);
    expect(march).toMatchObject({
      sold: "1500.00",
      returned: "500.00",
      orders: 1,
      units: 1,
      // El ticket es de las órdenes del período, antes de devoluciones ajenas.
      ticket: "2000.00",
    });

    const february = await periodTotals({
      from: "2001-02-01",
      to: "2001-02-28",
    });
    expect(february).toMatchObject({ sold: "1500.00", units: 3 });
  });

  test("el día se corta en la zona de acá, no en UTC", async () => {
    const { variantId } = await createVariant({ total: 50 });
    // 22:30 del 31 de marzo acá es 01:30 del 1° de abril en UTC.
    await createOrder([{ variantId, quantity: 1, price: "100.00" }], {
      when: at(31, "22:30"),
    });

    expect((await periodTotals(MARCH)).orders).toBe(1);
    expect(
      (await periodTotals({ from: "2001-04-01", to: "2001-04-30" })).orders,
    ).toBe(0);
  });

  test("sin ventas, todo en cero y el ticket también", async () => {
    expect(await periodTotals(MARCH)).toEqual({
      sold: "0",
      returned: "0",
      orders: 0,
      units: 0,
      ticket: "0",
    });
  });
});

describe("ventas en el tiempo", () => {
  test("un punto por día, con los días sin ventas en cero", async () => {
    const { variantId } = await createVariant({ total: 50 });
    const orderBy = await createOrder(
      [{ variantId, quantity: 2, price: "1000.00" }],
      { when: at(2) },
    );
    await createOrder([{ variantId, quantity: 1, price: "300.00" }], {
      when: at(2, "18:00"),
    });
    await createReturn(orderBy, 1, { when: at(4) });

    const series = await salesOverTime(
      { from: "2001-03-01", to: "2001-03-05" },
      "dia",
    );
    expect(series).toEqual([
      { date: "2001-03-01", sold: "0", orders: 0 },
      { date: "2001-03-02", sold: "2300.00", orders: 2 },
      { date: "2001-03-03", sold: "0", orders: 0 },
      { date: "2001-03-04", sold: "-1000.00", orders: 0 },
      { date: "2001-03-05", sold: "0", orders: 0 },
    ]);
  });

  test("por mes, un punto por mes aunque el rango empiece a mitad", async () => {
    const { variantId } = await createVariant({ total: 50 });
    await createOrder([{ variantId, quantity: 1, price: "100.00" }], {
      when: at(20),
    });

    const series = await salesOverTime(
      { from: "2001-01-15", to: "2001-04-10" },
      "mes",
    );
    expect(series.map((p) => [p.date, p.sold])).toEqual([
      ["2001-01-01", "0"],
      ["2001-02-01", "0"],
      ["2001-03-01", "100.00"],
      ["2001-04-01", "0"],
    ]);
  });

  test("los puntos suman lo mismo que el total", async () => {
    const { variantId } = await createVariant({ total: 50 });
    const a = await createOrder([{ variantId, quantity: 3, price: "250.50" }], {
      when: at(3),
    });
    await createOrder([{ variantId, quantity: 1, price: "99.99" }], {
      when: at(17),
    });
    await createReturn(a, 2, { when: at(25) });

    const series = await salesOverTime(MARCH, "dia");
    const total = sum(series.map((p) => p.sold));
    expect(total).toBe((await periodTotals(MARCH)).sold);
  });
});

describe("por producto, categoría y marca", () => {
  test("más vendidos, con su desglose por color y netos de devoluciones", async () => {
    const one = await createVariant({ total: 50 });
    const other = await createVariant({ total: 50 });
    await db.execute(sql`
      UPDATE order_items SET color_name = 'Negro' WHERE variant_id = ${one.variantId}`);

    const orderBy = await createOrder(
      [
        { variantId: one.variantId, quantity: 5, price: "100.00" },
        { variantId: other.variantId, quantity: 1, price: "2000.00" },
      ],
      { when: at(8) },
    );
    await db.execute(sql`
      UPDATE order_items SET color_name = 'Negro'
       WHERE order_id = ${orderBy} AND variant_id = ${one.variantId}`);
    await createReturn(orderBy, 2, { when: at(9) });

    const n1 = await names(one.variantId);
    const n2 = await names(other.variantId);

    const byRevenue = await bestSellers(MARCH, "ingresos");
    expect(byRevenue.map((p) => [p.name, p.units, p.sold])).toEqual([
      [n2.product, 1, "2000.00"],
      [n1.product, 3, "300.00"],
    ]);
    expect(byRevenue[1]).toMatchObject({
      brand: n1.brand,
      colors: [{ color: "Negro", units: 3, sold: "300.00" }],
    });

    const byUnits = await bestSellers(MARCH, "unidades");
    expect(byUnits.map((p) => p.name)).toEqual([n1.product, n2.product]);
  });

  test("sin tope trae todos, para la exportación (F9.2)", async () => {
    const one = await createVariant({ total: 50 });
    const other = await createVariant({ total: 50 });
    await createOrder(
      [
        { variantId: one.variantId, quantity: 1, price: "100.00" },
        { variantId: other.variantId, quantity: 1, price: "200.00" },
      ],
      { when: at(8) },
    );

    expect(await bestSellers(MARCH, "ingresos", 1)).toHaveLength(1);
    expect(await bestSellers(MARCH, "ingresos", null)).toHaveLength(2);
  });

  test("un producto solo devuelto no entra en el ranking", async () => {
    const { variantId } = await createVariant({ total: 50 });
    const februaryOrder = await createOrder(
      [{ variantId, quantity: 2, price: "100.00" }],
      { when: "2001-02-10 12:00-03" },
    );
    await createReturn(februaryOrder, 1, { when: at(5) });

    expect(await bestSellers(MARCH, "ingresos")).toEqual([]);
    // Pero sí resta en su categoría, como resta en el total.
    const [category] = await groupedSales(MARCH, "categoria");
    expect(category).toMatchObject({ units: -1, sold: "-100.00" });
  });

  test("por categoría y por marca, con los nombres de hoy", async () => {
    const one = await createVariant({ total: 50 });
    const other = await createVariant({ total: 50 });
    await createOrder(
      [
        { variantId: one.variantId, quantity: 1, price: "100.00" },
        { variantId: other.variantId, quantity: 2, price: "400.00" },
      ],
      { when: at(8) },
    );
    const n1 = await names(one.variantId);
    const n2 = await names(other.variantId);

    expect(
      (await groupedSales(MARCH, "categoria")).map((f) => [
        f.name,
        f.units,
        f.sold,
      ]),
    ).toEqual([
      [n2.category, 2, "800.00"],
      [n1.category, 1, "100.00"],
    ]);
    // El renglón dice «Marca de prueba» (el apoyo), y el reporte agrupa por
    // la marca del producto hoy.
    expect((await groupedSales(MARCH, "marca")).map((f) => f.name)).toEqual([
      n2.brand,
      n1.brand,
    ]);
  });
});

describe("web contra manual", () => {
  test("las dos filas salen siempre, netas de sus devoluciones", async () => {
    const { variantId } = await createVariant({ total: 50 });
    expect(await webVersusManual(MARCH)).toEqual([
      { origin: "web", sold: "0", orders: 0 },
      { origin: "manual", sold: "0", orders: 0 },
    ]);

    const web = await createOrder(
      [{ variantId, quantity: 2, price: "500.00" }],
      {
        when: at(3),
        origin: "web",
      },
    );
    await createOrder([{ variantId, quantity: 1, price: "700.00" }], {
      when: at(4),
    });
    await createReturn(web, 1, { when: at(6) });

    expect(await webVersusManual(MARCH)).toEqual([
      { origin: "web", sold: "500.00", orders: 1 },
      { origin: "manual", sold: "700.00", orders: 1 },
    ]);
  });
});
