import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test } from "vitest";

import { db } from "@/db";
import { DomainError } from "@/lib/errors";
import {
  createOrderFromCart,
  type CheckoutData,
} from "@/modules/orders/create";
import { deliveryMethod } from "@/modules/orders/delivery";
import {
  counters,
  cleanCatalog,
  stockMovements,
  createVariant,
} from "@/tests/support/catalog";
import {
  addToCart,
  orderLines,
  cartItemCount,
  readOrder,
  cleanCustomers,
  createCustomer,
  type Customer,
} from "@/tests/support/customers";
import { twoCompeting } from "@/tests/support/concurrency";
import { statusHistory, cleanOrders } from "@/tests/support/orders";

/** Creación de orden desde el carrito. RF-11, RF-12 · §8.4, §8.5. */

afterEach(async () => {
  await cleanOrders();
  await cleanCustomers();
  await cleanCatalog();
});

function purchase(
  customer: Customer,
  expected: CheckoutData["expected"],
  key = randomUUID(),
): CheckoutData {
  return {
    userId: customer.userId,
    idempotencyKey: key,
    delivery: { kind: "envio", addressId: customer.addressId },
    customerName: "Compradora de prueba",
    customerEmail: "compradora@ejemplo.test",
    customerPhone: "+5491155550000",
    expected,
  };
}

/** El precio final del producto de una variante, tal como lo ve la tienda. */
async function setPrice(
  variantId: string,
  price: string,
  discount = "0.00",
): Promise<void> {
  await db.execute(sql`
    UPDATE products SET price = ${price}, discount = ${discount}
     WHERE id = (SELECT product_id FROM product_variants WHERE id = ${variantId})`);
}

describe("el camino que tiene que funcionar", () => {
  test("crea la orden activa, reserva, cobra el total y vacía el carrito", async () => {
    const customer = await createCustomer();
    const { variantId } = await createVariant({ total: 10 });
    await setPrice(variantId, "1500.00", "500.00"); // final: 1000.00
    await addToCart(customer.cartId, variantId, 3);

    const result = await createOrderFromCart(
      purchase(customer, [{ variantId, unitPrice: "1000.00", quantity: 3 }]),
    );

    expect(result.alreadyExisted).toBe(false);
    // Los números de orden arrancan en 1000 para no parecer la orden n.º 1.
    expect(result.orderNumber).toBeGreaterThanOrEqual(1000);

    const order = await readOrder(result.orderId);
    expect(order.status).toBe("activa");
    expect(order.origin).toBe("web");
    expect(order.total).toBe("3000.00");

    // La reserva quedó puesta y el stock real no se tocó (RN-07).
    expect(await counters(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 3,
    });
    expect(await stockMovements(variantId)).toMatchObject([
      { type: "reserva", quantity: 3, stockAfter: 10, reservedAfter: 3 },
    ]);

    expect(await cartItemCount(customer.cartId)).toBe(0);
    expect(await statusHistory(result.orderId)).toMatchObject([
      { fromStatus: null, toStatus: "activa" },
    ]);
  });

  test("guarda el snapshot del comprador y de la dirección (RN-12)", async () => {
    const customer = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });
    await addToCart(customer.cartId, variantId, 1);

    const { orderId } = await createOrderFromCart(
      purchase(customer, [{ variantId, unitPrice: "1000.00", quantity: 1 }]),
    );

    const order = await readOrder(orderId);
    expect(order.customerName).toBe("Compradora de prueba");
    expect(order.customerPhone).toBe("+5491155550000");
    expect(order.shippingAddress).toMatchObject({
      street: "Av. Siempreviva",
      number: "742",
      city: "Rosario",
      province: "Santa Fe",
      postalCode: "S2000",
    });
  });

  test("el ítem guarda nombre, marca y precio, y sobrevive al catálogo", async () => {
    const customer = await createCustomer();
    const { variantId, productId } = await createVariant({ total: 5 });
    await addToCart(customer.cartId, variantId, 2);

    const { orderId } = await createOrderFromCart(
      purchase(customer, [{ variantId, unitPrice: "1000.00", quantity: 2 }]),
    );

    await db.execute(sql`
      UPDATE products SET name = 'Otro nombre', price = '99999.00'
       WHERE id = ${productId}`);

    const [item] = await orderLines(orderId);
    expect(item).toMatchObject({
      unitPrice: "1000.00",
      quantity: 2,
      subtotal: "2000.00",
    });
    expect(item.productName).not.toBe("Otro nombre");
    expect((await readOrder(orderId)).total).toBe("2000.00");
  });

  test("el total se suma en SQL y no pierde centavos", async () => {
    const customer = await createCustomer();
    const a = await createVariant({ total: 10 });
    const b = await createVariant({ total: 10 });
    await setPrice(a.variantId, "1010.10");
    await setPrice(b.variantId, "20.05");
    await addToCart(customer.cartId, a.variantId, 3);
    await addToCart(customer.cartId, b.variantId, 7);

    const { orderId } = await createOrderFromCart(
      purchase(customer, [
        { variantId: a.variantId, unitPrice: "1010.10", quantity: 3 },
        { variantId: b.variantId, unitPrice: "20.05", quantity: 7 },
      ]),
    );

    // 3030.30 + 140.35
    expect((await readOrder(orderId)).total).toBe("3170.65");
  });
});

describe("envío o retiro (RF-11, 2026-09-14)", () => {
  test("el retiro no guarda dirección, y se lee como retiro", async () => {
    const customer = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });
    await addToCart(customer.cartId, variantId, 1);

    const { orderId } = await createOrderFromCart({
      ...purchase(customer, [{ variantId, unitPrice: "1000.00", quantity: 1 }]),
      delivery: { kind: "retiro" },
    });

    const order = await readOrder(orderId);
    expect(order.shippingAddress).toBeNull();
    expect(deliveryMethod(order)).toBe("retiro");

    // Lo demás no cambia: la reserva no depende de cómo se entrega.
    expect(await counters(variantId)).toEqual({
      stockTotal: 5,
      reservedStock: 1,
    });
    expect(await cartItemCount(customer.cartId)).toBe(0);
  });

  test("el envío guarda la dirección, y se lee como envío", async () => {
    const customer = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });
    await addToCart(customer.cartId, variantId, 1);

    const { orderId } = await createOrderFromCart(
      purchase(customer, [{ variantId, unitPrice: "1000.00", quantity: 1 }]),
    );

    expect(deliveryMethod(await readOrder(orderId))).toBe("envio");
  });
});

describe("idempotencia (§8.5)", () => {
  test("dos envíos con la misma clave devuelven LA MISMA orden", async () => {
    const customer = await createCustomer();
    const { variantId } = await createVariant({ total: 10 });
    await addToCart(customer.cartId, variantId, 2);

    const key = randomUUID();
    const data = purchase(
      customer,
      [{ variantId, unitPrice: "1000.00", quantity: 2 }],
      key,
    );

    const first = await createOrderFromCart(data);
    const second = await createOrderFromCart(data);

    expect(second.orderId).toBe(first.orderId);
    expect(second.orderNumber).toBe(first.orderNumber);
    expect(second.alreadyExisted).toBe(true);

    // Se reservó UNA vez: es el punto de la clave.
    expect(await counters(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 2,
    });
    expect(await stockMovements(variantId)).toHaveLength(1);
  });

  test("dos claves distintas sí son dos órdenes", async () => {
    const customer = await createCustomer();
    const { variantId } = await createVariant({ total: 10 });
    await addToCart(customer.cartId, variantId, 2);

    const first = await createOrderFromCart(
      purchase(customer, [{ variantId, unitPrice: "1000.00", quantity: 2 }]),
    );

    // El carrito quedó vacío, así que hay que volver a llenarlo: es lo que
    // haría alguien comprando dos veces.
    await addToCart(customer.cartId, variantId, 1);
    const second = await createOrderFromCart(
      purchase(customer, [{ variantId, unitPrice: "1000.00", quantity: 1 }]),
    );

    expect(second.orderId).not.toBe(first.orderId);
    expect(await counters(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 3,
    });
  });

  test("la clave se guarda en la orden", async () => {
    const customer = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });
    await addToCart(customer.cartId, variantId, 1);

    const key = randomUUID();
    const { orderId } = await createOrderFromCart(
      purchase(
        customer,
        [{ variantId, unitPrice: "1000.00", quantity: 1 }],
        key,
      ),
    );

    expect((await readOrder(orderId)).idempotencyKey).toBe(key);
  });

  test("la clave de otro comprador no devuelve su orden (F10.5)", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    const { variantId } = await createVariant({ total: 10 });
    await addToCart(ana.cartId, variantId, 1);
    await addToCart(other.cartId, variantId, 1);

    const key = randomUUID();
    const anaOrder = await createOrderFromCart(
      purchase(ana, [{ variantId, unitPrice: "1000.00", quantity: 1 }], key),
    );

    // Con la misma clave, el otro no recibe el número de la orden de Ana:
    // no la encuentra entre las suyas y el índice único frena la suya.
    const attempt = createOrderFromCart(
      purchase(other, [{ variantId, unitPrice: "1000.00", quantity: 1 }], key),
    );
    await expect(attempt).rejects.toThrow();
    await attempt.catch((e: unknown) => {
      expect(JSON.stringify(e, Object.getOwnPropertyNames(e))).not.toContain(
        String(anaOrder.orderNumber),
      );
    });

    expect(await counters(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 1,
    });
  });
});

describe("reconfirmación: lo que cambió mientras miraba (§8.4 paso 3)", () => {
  test("el precio subió: PRICE_CHANGED con los dos números", async () => {
    const customer = await createCustomer();
    const { variantId } = await createVariant({ total: 10 });
    await addToCart(customer.cartId, variantId, 1);
    await setPrice(variantId, "1200.00");

    const failure = (await createOrderFromCart(
      purchase(customer, [{ variantId, unitPrice: "1000.00", quantity: 1 }]),
    ).catch((e: unknown) => e)) as DomainError;

    expect(failure).toBeInstanceOf(DomainError);
    expect(failure.code).toBe("PRICE_CHANGED");
    expect(failure.details).toMatchObject({
      items: [{ variantId, seenPrice: "1000.00", currentPrice: "1200.00" }],
    });

    // Nada creado, nada reservado, y el carrito intacto: la persona vuelve a
    // la pantalla y sigue teniendo su compra armada.
    expect(await counters(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 0,
    });
    expect(await cartItemCount(customer.cartId)).toBe(1);
  });

  test("un descuento nuevo también es un cambio, aunque sea a favor", async () => {
    const customer = await createCustomer();
    const { variantId } = await createVariant({ total: 10 });
    await addToCart(customer.cartId, variantId, 1);
    await setPrice(variantId, "1000.00", "300.00"); // final: 700.00

    await expect(
      createOrderFromCart(
        purchase(customer, [{ variantId, unitPrice: "1000.00", quantity: 1 }]),
      ),
    ).rejects.toMatchObject({ code: "PRICE_CHANGED" });
  });

  test("el producto se desactivó: PRODUCT_UNAVAILABLE, y pesa más que el precio", async () => {
    const customer = await createCustomer();
    const expensive = await createVariant({ total: 10 });
    const dead = await createVariant({ total: 10 });
    await addToCart(customer.cartId, expensive.variantId, 1);
    await addToCart(customer.cartId, dead.variantId, 1);

    await setPrice(expensive.variantId, "9999.00");
    await db.execute(sql`
      UPDATE products SET is_active = false WHERE id = ${dead.productId}`);

    const failure = (await createOrderFromCart(
      purchase(customer, [
        { variantId: expensive.variantId, unitPrice: "1000.00", quantity: 1 },
        { variantId: dead.variantId, unitPrice: "1000.00", quantity: 1 },
      ]),
    ).catch((e: unknown) => e)) as DomainError;

    // Con dos problemas, se avisa primero del que ya no se vende.
    expect(failure.code).toBe("PRODUCT_UNAVAILABLE");
    expect(failure.details).toMatchObject({
      items: [{ variantId: dead.variantId }],
    });
  });

  test("la variante se desactivó, aunque el producto siga activo", async () => {
    const customer = await createCustomer();
    const { variantId } = await createVariant({ total: 10 });
    await addToCart(customer.cartId, variantId, 1);
    await db.execute(sql`
      UPDATE product_variants SET is_active = false WHERE id = ${variantId}`);

    await expect(
      createOrderFromCart(
        purchase(customer, [{ variantId, unitPrice: "1000.00", quantity: 1 }]),
      ),
    ).rejects.toMatchObject({ code: "PRODUCT_UNAVAILABLE" });
  });

  test("apareció algo en el carrito que nunca vio, desde otra pestaña", async () => {
    const customer = await createCustomer();
    const seen = await createVariant({ total: 10 });
    const intruder = await createVariant({ total: 10 });
    await addToCart(customer.cartId, seen.variantId, 1);
    await addToCart(customer.cartId, intruder.variantId, 1);

    const failure = (await createOrderFromCart(
      purchase(customer, [
        { variantId: seen.variantId, unitPrice: "1000.00", quantity: 1 },
      ]),
    ).catch((e: unknown) => e)) as DomainError;

    // Confirmar así le cobraría algo que nunca estuvo en su resumen.
    expect(failure.code).toBe("PRICE_CHANGED");
    expect(failure.details).toMatchObject({ added: [intruder.variantId] });
    expect(await counters(seen.variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 0,
    });
  });

  test("desapareció del carrito algo que sí vio", async () => {
    const customer = await createCustomer();
    const kept = await createVariant({ total: 10 });
    const gone = await createVariant({ total: 10 });
    await addToCart(customer.cartId, kept.variantId, 1);

    const failure = (await createOrderFromCart(
      purchase(customer, [
        { variantId: kept.variantId, unitPrice: "1000.00", quantity: 1 },
        { variantId: gone.variantId, unitPrice: "1000.00", quantity: 1 },
      ]),
    ).catch((e: unknown) => e)) as DomainError;

    expect(failure.code).toBe("PRICE_CHANGED");
    expect(failure.details).toMatchObject({ removed: [gone.variantId] });
  });

  test("cambió la cantidad desde otra pestaña (F6.2)", async () => {
    const customer = await createCustomer();
    const { variantId } = await createVariant({ total: 10 });
    await addToCart(customer.cartId, variantId, 3);

    // Vio 1 y en el carrito hay 3: el precio es el mismo, el total no.
    const failure = (await createOrderFromCart(
      purchase(customer, [{ variantId, unitPrice: "1000.00", quantity: 1 }]),
    ).catch((e: unknown) => e)) as DomainError;

    expect(failure.code).toBe("PRICE_CHANGED");
    expect(failure.details).toMatchObject({
      quantities: [{ variantId, seenQuantity: 1, currentQuantity: 3 }],
    });
    expect(await counters(variantId)).toEqual({
      stockTotal: 10,
      reservedStock: 0,
    });
    expect(await cartItemCount(customer.cartId)).toBe(1);
  });
});

describe("lo que impide crear la orden", () => {
  test("sin stock suficiente: INSUFFICIENT_STOCK y no queda nada", async () => {
    const customer = await createCustomer();
    const { variantId } = await createVariant({ total: 5, reserved: 4 });
    await addToCart(customer.cartId, variantId, 3);

    await expect(
      createOrderFromCart(
        purchase(customer, [{ variantId, unitPrice: "1000.00", quantity: 3 }]),
      ),
    ).rejects.toMatchObject({
      code: "INSUFFICIENT_STOCK",
      details: { variantId },
      // Dice cuál y qué hacer; la cantidad la ajusta sola la pantalla.
      message: expect.stringContaining(
        "Revisá el resumen y confirmá otra vez.",
      ),
    });

    // Todo o nada (§8.3 regla 1), carrito incluido.
    const [{ n }] = await db.execute<{ n: number }>(sql`
      SELECT count(*)::int AS n FROM orders WHERE user_id = ${customer.userId}`);
    expect(n).toBe(0);
    expect(await stockMovements(variantId)).toHaveLength(0);
    expect(await cartItemCount(customer.cartId)).toBe(1);
  });

  test("si un ítem no entra, tampoco entra el que sí tenía stock", async () => {
    const customer = await createCustomer();
    const available = await createVariant({ total: 50 });
    const unavailable = await createVariant({ total: 1 });
    await addToCart(customer.cartId, available.variantId, 2);
    await addToCart(customer.cartId, unavailable.variantId, 5);

    await expect(
      createOrderFromCart(
        purchase(customer, [
          { variantId: available.variantId, unitPrice: "1000.00", quantity: 2 },
          {
            variantId: unavailable.variantId,
            unitPrice: "1000.00",
            quantity: 5,
          },
        ]),
      ),
    ).rejects.toMatchObject({ code: "INSUFFICIENT_STOCK" });

    expect(await counters(available.variantId)).toEqual({
      stockTotal: 50,
      reservedStock: 0,
    });
  });

  test("carrito vacío", async () => {
    const customer = await createCustomer();

    await expect(
      createOrderFromCart(purchase(customer, [])),
    ).rejects.toMatchObject({ code: "VALIDATION" });
  });

  test("la dirección de otra persona es NOT_FOUND", async () => {
    const customer = await createCustomer();
    const stranger = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });
    await addToCart(customer.cartId, variantId, 1);

    // Sin RLS, el filtro por user_id en la aplicación es la única barrera
    // (§13.8). Cambiar el id en la petición no puede alcanzar para mandarse
    // el pedido a la dirección de otro.
    await expect(
      createOrderFromCart({
        ...purchase(customer, [
          { variantId, unitPrice: "1000.00", quantity: 1 },
        ]),
        delivery: { kind: "envio", addressId: stranger.addressId },
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

test("dos compradores sobre la última unidad: una orden y un rechazo", async () => {
  // La Compuerta F4 desde el checkout: la fila bloqueada deja a las dos
  // esperando, y se despiertan una detrás de la otra.
  const { variantId } = await createVariant({ total: 1 });
  const one = await createCustomer();
  const other = await createCustomer();
  await addToCart(one.cartId, variantId, 1);
  await addToCart(other.cartId, variantId, 1);

  const results = await twoCompeting(
    (tx) =>
      tx
        .execute(
          sql`SELECT 1 FROM product_variants WHERE id = ${variantId} FOR UPDATE`,
        )
        .then(() => undefined),
    () =>
      createOrderFromCart(
        purchase(one, [{ variantId, unitPrice: "1000.00", quantity: 1 }]),
      ),
    () =>
      createOrderFromCart(
        purchase(other, [{ variantId, unitPrice: "1000.00", quantity: 1 }]),
      ),
  );

  const fulfilled = results.filter((r) => r.status === "fulfilled");
  const rejected = results.filter((r) => r.status === "rejected");

  expect(fulfilled).toHaveLength(1);
  expect(rejected).toHaveLength(1);
  expect(rejected[0].reason).toMatchObject({ code: "INSUFFICIENT_STOCK" });

  expect(await counters(variantId)).toEqual({
    stockTotal: 1,
    reservedStock: 1,
  });
  expect(await stockMovements(variantId)).toHaveLength(1);

  const loser = results[0].status === "rejected" ? one : other;
  expect(await cartItemCount(loser.cartId)).toBe(1);
});

describe("guardar el teléfono en la cuenta (#240)", () => {
  async function accountPhone(userId: string) {
    const [row] = await db.execute<{ phone: string | null }>(sql`
      SELECT phone FROM user_profiles WHERE id = ${userId}`);
    return row?.phone;
  }

  async function withoutPhone() {
    const customer = await createCustomer();
    await db.execute(
      sql`UPDATE user_profiles SET phone = NULL WHERE id = ${customer.userId}`,
    );
    const { variantId } = await createVariant({ total: 5 });
    await addToCart(customer.cartId, variantId, 1);
    const expected = [{ variantId, unitPrice: "1000.00", quantity: 1 }];
    return { customer, expected };
  }

  test("sin teléfono y con la casilla marcada, queda el de la orden", async () => {
    const { customer, expected } = await withoutPhone();

    await createOrderFromCart({
      ...purchase(customer, expected),
      savePhoneToAccount: true,
    });

    expect(await accountPhone(customer.userId)).toBe("+5491155550000");
  });

  test("con la casilla desmarcada, la cuenta sigue sin teléfono", async () => {
    const { customer, expected } = await withoutPhone();

    await createOrderFromCart({
      ...purchase(customer, expected),
      savePhoneToAccount: false,
    });

    expect(await accountPhone(customer.userId)).toBeNull();
  });

  test("si la cuenta ya tiene uno (otra pestaña lo guardó), no lo pisa", async () => {
    const { customer, expected } = await withoutPhone();
    await db.execute(sql`
      UPDATE user_profiles SET phone = '+5492920555555' WHERE id = ${customer.userId}`);

    await createOrderFromCart({
      ...purchase(customer, expected),
      savePhoneToAccount: true,
    });

    expect(await accountPhone(customer.userId)).toBe("+5492920555555");
  });

  test("si la orden no sale, el teléfono tampoco se guarda", async () => {
    const { customer, expected } = await withoutPhone();
    await setPrice(expected[0]!.variantId, "2000.00");

    await expect(
      createOrderFromCart({
        ...purchase(customer, expected),
        savePhoneToAccount: true,
      }),
    ).rejects.toBeInstanceOf(DomainError);

    expect(await accountPhone(customer.userId)).toBeNull();
  });
});
