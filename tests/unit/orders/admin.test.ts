import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test } from "vitest";

import { db } from "@/db";
import { cleanCatalog, createVariant } from "@/tests/support/catalog";
import {
  addToCart,
  cleanCustomers,
  createCustomer,
  type Customer,
} from "@/tests/support/customers";
import { cleanOrders } from "@/tests/support/orders";

import { cancelOrder, finalizeOrder } from "@/modules/orders/statuses";
import {
  EMPTY_FILTERS,
  readFilters,
  filtersUrl,
  type OrderFilters,
} from "@/modules/orders/filters-admin";
import { createOrderFromCart } from "@/modules/orders/create";
import {
  countByStatus,
  readAdminOrder,
  listAdminOrders,
} from "@/modules/orders/queries-admin";

/**
 * Listado y detalle de órdenes en el panel (RF-21 · TS §5.6). La base es la
 * del desarrollo y el panel no filtra por usuario: cada test se acota a sus
 * órdenes con un apellido único.
 */

afterEach(async () => {
  await cleanOrders();
  await cleanCustomers();
  await cleanCatalog();
});

/** Un apellido que no puede existir en la base: acota cada test a lo suyo. */
function randomLastName(): string {
  return `Zzz${randomUUID().slice(0, 8)}`;
}

function filters(changes: Partial<OrderFilters> = {}): OrderFilters {
  return { ...EMPTY_FILTERS, tab: "todas", ...changes };
}

async function createOrderFor(
  customer: Customer,
  {
    name,
    email = "rosa@ejemplo.test",
    quantity = 1,
    delivery = "retiro",
  }: {
    name: string;
    email?: string | null;
    quantity?: number;
    delivery?: "envio" | "retiro";
  },
): Promise<{ orderId: string; orderNumber: number }> {
  const { variantId } = await createVariant({ total: 20 });
  await addToCart(customer.cartId, variantId, quantity);
  const { orderId, orderNumber } = await createOrderFromCart({
    userId: customer.userId,
    idempotencyKey: randomUUID(),
    delivery:
      delivery === "envio"
        ? { kind: "envio", addressId: customer.addressId }
        : { kind: "retiro" },
    customerName: name,
    customerEmail: email,
    customerPhone: "+5492920111111",
    expected: [{ variantId, unitPrice: "1000.00", quantity }],
  });
  return { orderId, orderNumber };
}

describe("los filtros de la URL", () => {
  test("sin parámetros arranca en «Activas», página 1", () => {
    expect(readFilters({})).toEqual(EMPTY_FILTERS);
    expect(filtersUrl(EMPTY_FILTERS)).toBe("/admin/ordenes");
  });

  test("lo que no se reconoce se descarta en vez de fallar", () => {
    const f = readFilters({
      estado: "inventadas",
      origen: "correo",
      desde: "ayer",
      // Tiene forma de fecha y no existe: entraría a Postgres a hacerlo fallar.
      hasta: "2026-02-31",
      pagina: "-3",
    });

    expect(f).toEqual(EMPTY_FILTERS);
  });

  test("un rango al revés se endereza (no devuelve vacío)", () => {
    const f = readFilters({ desde: "2026-03-30", hasta: "2026-03-01" });
    expect(f.from).toBe("2026-03-01");
    expect(f.to).toBe("2026-03-30");
  });

  test("la URL sólo lleva lo que se cambió", () => {
    expect(filtersUrl(filters({ tab: "canceladas", q: "gómez" }))).toBe(
      "/admin/ordenes?estado=canceladas&q=g%C3%B3mez",
    );
  });
});

describe("el listado", () => {
  test("trae las de todos los compradores, de la más nueva a la más vieja", async () => {
    const surname = randomLastName();
    const one = await createCustomer();
    const other = await createCustomer();
    const first = await createOrderFor(one, { name: `Rosa ${surname}` });
    const second = await createOrderFor(other, { name: `Lucía ${surname}` });

    const { orders, total } = await listAdminOrders(filters({ q: surname }));

    // Son de dos cuentas distintas: el panel no filtra por usuario.
    expect(total).toBe(2);
    expect(orders.map((o) => o.orderNumber)).toEqual([
      second.orderNumber,
      first.orderNumber,
    ]);
    expect(orders[0]).toMatchObject({ status: "activa", origin: "web" });
  });

  test("cuenta unidades y no renglones", async () => {
    const surname = randomLastName();
    const customer = await createCustomer();
    await createOrderFor(customer, { name: `Rosa ${surname}`, quantity: 3 });

    const { orders } = await listAdminOrders(filters({ q: surname }));
    expect(orders[0].units).toBe(3);
    // El total llega como cadena: `Money` no pasa por `number` (§6).
    expect(orders[0].total).toBe("3000.00");
  });

  test("cada solapa trae su estado, y «Todas» los tres", async () => {
    const surname = randomLastName();
    const customer = await createCustomer();
    const isActive = await createOrderFor(customer, { name: `Ana ${surname}` });
    const finalized = await createOrderFor(customer, {
      name: `Bea ${surname}`,
    });
    const cancelled = await createOrderFor(customer, {
      name: `Cora ${surname}`,
    });

    await db.transaction((tx) =>
      finalizeOrder(tx, { orderId: finalized.orderId }),
    );
    await db.transaction((tx) =>
      cancelOrder(tx, { orderId: cancelled.orderId }),
    );

    const inTab = async (tab: OrderFilters["tab"]) =>
      (await listAdminOrders(filters({ tab, q: surname }))).orders.map(
        (o) => o.orderNumber,
      );

    expect(await inTab("activas")).toEqual([isActive.orderNumber]);
    expect(await inTab("finalizadas")).toEqual([finalized.orderNumber]);
    expect(await inTab("canceladas")).toEqual([cancelled.orderNumber]);
    expect((await inTab("todas")).sort()).toEqual(
      [
        isActive.orderNumber,
        finalized.orderNumber,
        cancelled.orderNumber,
      ].sort(),
    );
  });

  test("busca por número exacto, por nombre sin tildes y por email", async () => {
    const surname = randomLastName();
    const customer = await createCustomer();
    const { orderNumber } = await createOrderFor(customer, {
      name: `Martín Gómez ${surname}`,
      email: "martin.gomez@ejemplo.test",
    });

    const orderNumbers = async (q: string) =>
      (await listAdminOrders(filters({ q }))).orders.map((o) => o.orderNumber);

    expect(await orderNumbers(String(orderNumber))).toEqual([orderNumber]);
    // Como se escribe en todas las pantallas del proyecto.
    expect(await orderNumbers(`#${orderNumber}`)).toEqual([orderNumber]);
    // «Gomez» tiene que encontrar a «Gómez», y al revés.
    expect(await orderNumbers(`gomez ${surname}`)).toEqual([orderNumber]);
    expect(await orderNumbers("martin.gomez@ejemplo.test")).toEqual([
      orderNumber,
    ]);

    // El número es un identificador, no una exploración: un prefijo no trae
    // la orden, porque quien lo escribe está yendo a una en particular.
    expect(await orderNumbers(String(orderNumber).slice(0, 3))).toEqual([]);
  });

  test("el filtro por origen separa la web de las manuales", async () => {
    const surname = randomLastName();
    const customer = await createCustomer();
    const web = await createOrderFor(customer, { name: `Rosa ${surname}` });

    const [manual] = await db.execute<{ orderNumber: number }>(sql`
      INSERT INTO orders (origin, status, customer_name, customer_phone)
      VALUES ('manual', 'activa', ${`Vecina ${surname}`}, '+5492920111111')
      RETURNING order_number AS "orderNumber"`);

    const orderNumbers = async (origin: OrderFilters["origin"]) =>
      (await listAdminOrders(filters({ origin, q: surname }))).orders.map(
        (o) => o.orderNumber,
      );

    expect(await orderNumbers("web")).toEqual([web.orderNumber]);
    expect(await orderNumbers("manual")).toEqual([manual.orderNumber]);
    expect((await orderNumbers("todos")).length).toBe(2);

    await db.execute(sql`
      DELETE FROM orders WHERE order_number = ${manual.orderNumber}`);
  });

  test("el rango incluye el día de «hasta» entero, en la zona de acá", async () => {
    const surname = randomLastName();
    const customer = await createCustomer();
    const { orderId, orderNumber } = await createOrderFor(customer, {
      name: `Rosa ${surname}`,
    });

    // Las 23:30 de un 10 de marzo en Argentina son las 02:30 UTC del 11. Es
    // exactamente el caso que se rompe si el corte no lleva zona horaria: la
    // pantalla diría «10» y el filtro la contaría en el «11».
    await db.execute(sql`
      UPDATE orders SET created_at = '2026-03-10 23:30:00-03'
       WHERE id = ${orderId}`);

    const between = async (from: string, to: string) =>
      (await listAdminOrders(filters({ q: surname, from, to }))).orders.map(
        (o) => o.orderNumber,
      );

    expect(await between("2026-03-10", "2026-03-10")).toEqual([orderNumber]);
    expect(await between("2026-03-01", "2026-03-31")).toEqual([orderNumber]);
    expect(await between("2026-03-11", "2026-03-31")).toEqual([]);
    expect(await between("2026-03-01", "2026-03-09")).toEqual([]);
  });

  test("en «Finalizadas» el rango mira cuándo se entregó, no cuándo se cargó", async () => {
    const surname = randomLastName();
    const customer = await createCustomer();
    const { orderId, orderNumber } = await createOrderFor(customer, {
      name: `Rosa ${surname}`,
    });

    // Cargada en febrero y entregada en marzo: el tablero del inicio la cuenta
    // en marzo (RF-28), y el listado tiene que coincidir.
    await db.transaction((tx) => finalizeOrder(tx, { orderId }));
    await db.execute(sql`
      UPDATE orders
         SET created_at   = '2026-02-27 10:00:00-03',
             finalized_at = '2026-03-05 10:00:00-03'
       WHERE id = ${orderId}`);

    const inMarch = async (tab: "finalizadas" | "todas") =>
      (
        await listAdminOrders(
          filters({
            tab,
            q: surname,
            from: "2026-03-01",
            to: "2026-03-31",
          }),
        )
      ).orders.map((o) => o.orderNumber);

    expect(await inMarch("finalizadas")).toEqual([orderNumber]);

    // «Todas» mezcla los tres estados, así que sigue recortando por la fecha
    // de carga: ahí la orden es de febrero.
    expect(await inMarch("todas")).toEqual([]);
  });

  test("en «Canceladas» mira cuándo se canceló", async () => {
    const surname = randomLastName();
    const customer = await createCustomer();
    const { orderId, orderNumber } = await createOrderFor(customer, {
      name: `Rosa ${surname}`,
    });

    await db.transaction((tx) =>
      cancelOrder(tx, { orderId, reason: "Se arrepintió" }),
    );
    await db.execute(sql`
      UPDATE orders
         SET created_at   = '2026-02-27 10:00:00-03',
             cancelled_at = '2026-03-05 10:00:00-03'
       WHERE id = ${orderId}`);

    const r = await listAdminOrders(
      filters({
        tab: "canceladas",
        q: surname,
        from: "2026-03-01",
        to: "2026-03-31",
      }),
    );
    expect(r.orders.map((o) => o.orderNumber)).toEqual([orderNumber]);
  });

  test("pagina, y la segunda página no repite la primera", async () => {
    const surname = randomLastName();
    const customer = await createCustomer();
    for (const name of ["Ana", "Bea", "Cora"]) {
      await createOrderFor(customer, { name: `${name} ${surname}` });
    }

    const p1 = await listAdminOrders({
      ...filters({ q: surname }),
      page: 1,
    });
    // `PAGE_SIZE` es 40 y acá hay 3: para probar el corte sin crear cuarenta
    // órdenes se mira que el total sea el de TODAS y no el de la página.
    expect(p1.total).toBe(3);
    expect(p1.orders).toHaveLength(3);

    const p2 = await listAdminOrders({
      ...filters({ q: surname }),
      page: 2,
    });
    expect(p2.total).toBe(3);
    expect(p2.orders).toHaveLength(0);
  });

  test("el contador de las solapas sube con cada orden nueva", async () => {
    const before = await countByStatus();
    const customer = await createCustomer();
    const { orderId } = await createOrderFor(customer, {
      name: `Rosa ${randomLastName()}`,
    });

    expect((await countByStatus()).activa).toBe(before.activa + 1);

    await db.transaction((tx) => cancelOrder(tx, { orderId }));

    const after = await countByStatus();
    expect(after.activa).toBe(before.activa);
    expect(after.cancelada).toBe(before.cancelada + 1);
  });
});

describe("el detalle", () => {
  test("trae los ítems con precio unitario y subtotal, y la cuenta", async () => {
    const customer = await createCustomer();
    const { orderNumber } = await createOrderFor(customer, {
      name: `Rosa ${randomLastName()}`,
      quantity: 2,
      delivery: "envio",
    });

    const order = (await readAdminOrder(orderNumber))!;

    expect(order.items).toHaveLength(1);
    expect(order.items[0]).toMatchObject({
      quantity: 2,
      unitPrice: "1000.00",
      subtotal: "2000.00",
    });
    expect(order.units).toBe(2);
    expect(order.total).toBe("2000.00");
    expect(order.shippingAddress).toMatchObject({ street: "Av. Siempreviva" });

    // La cuenta del comprador es OTRO dato que el nombre del pedido.
    expect(order.account).toMatchObject({ id: customer.userId });
    expect(order.account!.name).not.toBe(order.customerName);
  });

  test("una orden manual sin cuenta no inventa una", async () => {
    const [row] = await db.execute<{ orderNumber: number }>(sql`
      INSERT INTO orders (origin, status, customer_name, customer_phone)
      VALUES ('manual', 'activa', 'Vecina del kiosco', '+5492920111111')
      RETURNING order_number AS "orderNumber"`);

    const order = (await readAdminOrder(row.orderNumber))!;
    expect(order.origin).toBe("manual");
    expect(order.account).toBeNull();
    expect(order.items).toEqual([]);

    await db.execute(
      sql`DELETE FROM orders WHERE order_number = ${row.orderNumber}`,
    );
  });

  test("el historial distingue el arrepentimiento de la cancelación del panel", async () => {
    const customer = await createCustomer();
    const seller = await createCustomer();
    const ownOrder = await createOrderFor(customer, {
      name: `Rosa ${randomLastName()}`,
    });
    const foreignOrder = await createOrderFor(customer, {
      name: `Rosa ${randomLastName()}`,
    });

    await db.transaction((tx) =>
      cancelOrder(tx, {
        orderId: ownOrder.orderId,
        actorUserId: customer.userId,
      }),
    );
    await db.transaction((tx) =>
      cancelOrder(tx, {
        orderId: foreignOrder.orderId,
        actorUserId: seller.userId,
        reason: "Sin stock real",
      }),
    );

    const withdrawn = (await readAdminOrder(ownOrder.orderNumber))!;
    const fromAdmin = (await readAdminOrder(foreignOrder.orderNumber))!;

    // La primera entrada de toda orden es el alta, sin estado anterior.
    expect(withdrawn.history[0]).toMatchObject({
      from: null,
      to: "activa",
    });
    expect(withdrawn.history[1]).toMatchObject({
      from: "activa",
      to: "cancelada",
      isCustomer: true,
      reason: null,
    });
    expect(fromAdmin.history[1]).toMatchObject({
      isCustomer: false,
      reason: "Sin stock real",
    });
    // El autor se nombra: el historial sin quién no sirve de historial (RF-23).
    expect(fromAdmin.history[1].author).toBeTruthy();
  });

  test("un número que no existe no es una orden vacía", async () => {
    expect(await readAdminOrder(999_999_999)).toBeNull();
  });
});
