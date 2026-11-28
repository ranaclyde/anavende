import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test } from "vitest";

import { db } from "@/db";
import { whatsappLink, orderMessage } from "@/lib/whatsapp";
import { createOrderFromCart } from "@/modules/orders/create";
import { readCustomerOrder } from "@/modules/orders/queries";
import { cleanCatalog, createVariant } from "@/tests/support/catalog";
import {
  addToCart,
  cleanCustomers,
  createCustomer,
  type Customer,
} from "@/tests/support/customers";
import { cleanOrders } from "@/tests/support/orders";

/**
 * La pantalla de confirmación y su mensaje de WhatsApp (RF-12). Que recargar
 * no duplica se prueba en `create.test.ts` (§8.5): la pantalla solo lee.
 */

afterEach(async () => {
  await cleanOrders();
  await cleanCustomers();
  await cleanCatalog();
});

async function createOrderFor(
  customer: Customer,
  items: { variantId: string; unitPrice: string; quantity: number }[],
): Promise<number> {
  const { orderNumber } = await createOrderFromCart({
    userId: customer.userId,
    idempotencyKey: randomUUID(),
    delivery: { kind: "envio", addressId: customer.addressId },
    customerName: "Rosa Pereyra",
    customerEmail: "rosa@ejemplo.test",
    customerPhone: "+5491155550000",
    expected: items,
  });
  return orderNumber;
}

async function setPrice(variantId: string, price: string): Promise<void> {
  await db.execute(sql`
    UPDATE products SET price = ${price}, discount = '0.00'
     WHERE id = (SELECT product_id FROM product_variants WHERE id = ${variantId})`);
}

describe("lo que la pantalla necesita leer", () => {
  test("trae los ítems del snapshot, el nombre del pedido y las unidades", async () => {
    const customer = await createCustomer();
    const one = await createVariant({ total: 10 });
    const other = await createVariant({ total: 10 });
    await setPrice(one.variantId, "1500.00");
    await setPrice(other.variantId, "2000.00");
    await addToCart(customer.cartId, one.variantId, 3);
    await addToCart(customer.cartId, other.variantId, 1);

    const orderNumber = await createOrderFor(customer, [
      { variantId: one.variantId, unitPrice: "1500.00", quantity: 3 },
      { variantId: other.variantId, unitPrice: "2000.00", quantity: 1 },
    ]);

    const order = await readCustomerOrder(customer.userId, orderNumber);

    expect(order).not.toBeNull();
    expect(order!.orderNumber).toBe(orderNumber);
    expect(order!.total).toBe("6500.00");
    // Cuatro unidades en dos renglones: el contador cuenta unidades, no
    // renglones, igual que el resumen del checkout.
    expect(order!.units).toBe(4);
    // El del pedido, que puede no ser el de la cuenta.
    expect(order!.customerName).toBe("Rosa Pereyra");

    expect(order!.items).toHaveLength(2);
    const byPrice = [...order!.items].sort((a, b) =>
      a.unitPrice.localeCompare(b.unitPrice),
    );
    expect(byPrice[0]).toMatchObject({
      quantity: 3,
      unitPrice: "1500.00",
      subtotal: "4500.00",
    });
    expect(byPrice[1]).toMatchObject({
      quantity: 1,
      unitPrice: "2000.00",
      subtotal: "2000.00",
    });
    // Como texto y no como número: `Money` es string en todo el sistema, y
    // un `json_build_object` sin el `::text` los devolvería con la precisión
    // de un float.
    for (const item of order!.items) {
      expect(typeof item.unitPrice).toBe("string");
      expect(typeof item.subtotal).toBe("string");
    }
  });

  test("los precios del snapshot sobreviven al cambio de precio", async () => {
    const customer = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });
    await setPrice(variantId, "1000.00");
    await addToCart(customer.cartId, variantId, 2);

    const orderNumber = await createOrderFor(customer, [
      { variantId, unitPrice: "1000.00", quantity: 2 },
    ]);

    await setPrice(variantId, "9999.00");

    const order = await readCustomerOrder(customer.userId, orderNumber);
    expect(order!.items[0].unitPrice).toBe("1000.00");
    expect(order!.total).toBe("2000.00");
  });

  test("la orden de otro es indistinguible de una que no existe (§13.8)", async () => {
    const customer = await createCustomer();
    const stranger = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });
    await addToCart(customer.cartId, variantId, 1);
    const orderNumber = await createOrderFor(customer, [
      { variantId, unitPrice: "1000.00", quantity: 1 },
    ]);

    expect(await readCustomerOrder(stranger.userId, orderNumber)).toBeNull();
    expect(await readCustomerOrder(customer.userId, 999_999)).toBeNull();
  });
});

describe("el mensaje de WhatsApp del pedido", () => {
  const items = [
    { name: "Teclado K120", brand: "Logitech", color: "Negro", quantity: 2 },
    { name: "Mouse M170", brand: "Logitech", color: null, quantity: 1 },
  ];

  test("lleva el número, el nombre, qué se compró y el total", () => {
    const message = orderMessage(1043, "Rosa Pereyra", items, "$ 49.000,00");

    // En su propio renglón: es lo que se busca en el panel.
    expect(message).toContain("Pedido #1043, a nombre de Rosa Pereyra");
    expect(message).toContain("2 × Teclado K120 (Logitech), negro");
    expect(message).toContain("Total: $ 49.000,00");
  });

  test("sin color no deja la coma colgando", () => {
    const message = orderMessage(1043, "Rosa Pereyra", items, "$ 1,00");
    expect(message).toContain("1 × Mouse M170 (Logitech)\n");
    expect(message).not.toContain("(Logitech), \n");
  });

  test("no lleva precios por unidad: para eso está el panel", () => {
    const message = orderMessage(1043, "Rosa Pereyra", items, "$ 49.000,00");
    // Un solo monto en todo el mensaje, y es el total.
    expect(message.match(/\$/g)).toHaveLength(1);
  });

  test("el enlace escapa el salto de línea, el acento y el peso", () => {
    const link = whatsappLink(
      "+5491155550000",
      orderMessage(1043, "Rosa Pereyra", items, "$ 49.000,00"),
    );

    expect(link.startsWith("https://wa.me/5491155550000?text=")).toBe(true);
    // Ni un carácter crudo de los tres que rompen el enlace.
    const text = link.slice("https://wa.me/5491155550000?text=".length);
    expect(text).not.toMatch(/[\n$¡]/);
    expect(decodeURIComponent(text)).toContain("Pedido #1043");
  });
});
