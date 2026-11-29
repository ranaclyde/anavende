import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

import { db } from "@/db";
import { formatMoney } from "@/lib/money";
import { notifyNewOrder, noticeData } from "@/modules/orders/notify";
import { createOrderFromCart } from "@/modules/orders/create";
import { cleanCatalog, createVariant } from "@/tests/support/catalog";
import {
  addToCart,
  cleanCustomers,
  createCustomer,
  type Customer,
} from "@/tests/support/customers";
import { cleanOrders } from "@/tests/support/orders";

/**
 * E4, el aviso de nueva orden (RF-30 · TS §14): si falla, la orden se crea
 * igual. Se prueban los datos y no el HTML: `react-dom/server` no existe bajo
 * la condición `react-server` con la que corren los tests (ver `notify.tsx`).
 */

const NOTIFICATION_EMAIL = "avisos-de-prueba@ejemplo.test";

/** La fila de `site_settings` no la crea ninguna migración (§5.9). */
async function setUpNotificationEmail(): Promise<void> {
  await db.execute(sql`
    INSERT INTO site_settings (id, whatsapp_number, admin_notification_email)
    VALUES (1, '+5492920000000', ${NOTIFICATION_EMAIL})
    ON CONFLICT (id) DO UPDATE
       SET admin_notification_email = ${NOTIFICATION_EMAIL}, updated_at = now()`);
}

let previousConfig: { whatsapp: string; email: string } | null = null;

beforeEach(async () => {
  const [row] = await db.execute<{ whatsapp: string; email: string }>(sql`
    SELECT whatsapp_number AS whatsapp, admin_notification_email AS email
      FROM site_settings WHERE id = 1`);
  previousConfig = row ?? null;
});

afterEach(async () => {
  // La configuración es de la instalación, no de este test: si había fila, se
  // la devuelve como estaba; si no había, se borra la que se creó acá.
  if (previousConfig) {
    await db.execute(sql`
      INSERT INTO site_settings (id, whatsapp_number, admin_notification_email)
      VALUES (1, ${previousConfig.whatsapp}, ${previousConfig.email})
      ON CONFLICT (id) DO UPDATE
         SET whatsapp_number = ${previousConfig.whatsapp},
             admin_notification_email = ${previousConfig.email}`);
  } else {
    await db.execute(sql`DELETE FROM site_settings WHERE id = 1`);
  }
  await cleanOrders();
  await cleanCustomers();
  await cleanCatalog();
});

async function createOrderFor(
  customer: Customer,
  items: { variantId: string; unitPrice: string; quantity: number }[],
  delivery: "envio" | "retiro" = "envio",
): Promise<string> {
  const { orderId } = await createOrderFromCart({
    userId: customer.userId,
    idempotencyKey: randomUUID(),
    delivery:
      delivery === "envio"
        ? { kind: "envio", addressId: customer.addressId }
        : { kind: "retiro" },
    customerName: "Rosa Pereyra",
    customerEmail: "rosa@ejemplo.test",
    customerPhone: "+5492920111111",
    expected: items,
  });
  return orderId;
}

async function createTestOrder(
  delivery: "envio" | "retiro" = "envio",
): Promise<string> {
  const customer = await createCustomer();
  const { variantId } = await createVariant({ total: 10 });
  await db.execute(sql`
    UPDATE products SET price = '1500.00', discount = '0.00'
     WHERE id = (SELECT product_id FROM product_variants WHERE id = ${variantId})`);
  await addToCart(customer.cartId, variantId, 2);
  return createOrderFor(
    customer,
    [{ variantId, unitPrice: "1500.00", quantity: 2 }],
    delivery,
  );
}

describe("lo que dice el aviso", () => {
  beforeEach(setUpNotificationEmail);

  test("va a la casilla configurada, con el número en el asunto", async () => {
    const orderId = await createTestOrder();
    const notice = (await noticeData(orderId))!;

    expect(notice.to).toBe(NOTIFICATION_EMAIL);
    // El número primero: es por lo que se busca en una bandeja llena.
    expect(notice.subject).toMatch(/^Pedido #\d+ de Rosa Pereyra — \$/);
    // Y la referencia que va a Sentry NO lleva el nombre (§16).
    expect(notice.reference).toMatch(/^orden #\d+$/);
    expect(notice.reference).not.toContain("Rosa");
  });

  test("lleva comprador, teléfono, ítems y total (RF-30)", async () => {
    const orderId = await createTestOrder();
    const { props } = (await noticeData(orderId))!;

    expect(props.customer).toBe("Rosa Pereyra");
    expect(props.phone).toBe("+5492920111111");
    expect(props.email).toBe("rosa@ejemplo.test");
    expect(props.total).toBe(formatMoney("3000.00"));
    expect(props.items).toHaveLength(1);
    expect(props.items[0]).toMatchObject({
      quantity: 2,
      unitPrice: formatMoney("1500.00"),
      subtotal: formatMoney("3000.00"),
    });
    // Los montos llegan formateados: la plantilla no hace aritmética (§7.1).
    expect(props.total).toMatch(/^\$/);
    // RF-30: enlace al detalle, por número, como el asunto.
    expect(props.link.endsWith(`/admin/ordenes/${props.orderNumber}`)).toBe(
      true,
    );
  });

  test("con envío dice la dirección entera; con retiro no dice dónde", async () => {
    const withShipping = (await noticeData(await createTestOrder("envio")))!;
    // Entera: es lo que se le copia al mensajero.
    expect(withShipping.props.delivery).toBe(
      "Envío a Av. Siempreviva 742, Rosario, Santa Fe, S2000",
    );

    await cleanOrders();
    await cleanCustomers();
    await cleanCatalog();

    const withPickup = (await noticeData(await createTestOrder("retiro")))!;
    // RN-10: el punto de entrega lo pasa ella por WhatsApp, no el email.
    expect(withPickup.props.delivery).toBe("Retira en el punto de entrega");
  });
});

describe("lo que no puede hacer nunca", () => {
  test("sin casilla configurada no arma nada, y no explota", async () => {
    await db.execute(sql`DELETE FROM site_settings WHERE id = 1`);
    const orderId = await createTestOrder();

    expect(await noticeData(orderId)).toBeNull();
    // Y el que llama tampoco ve una excepción: la orden ya está creada.
    expect(await notifyNewOrder(orderId)).toBe(false);
  });

  test("una orden que no existe devuelve false, no una excepción", async () => {
    await setUpNotificationEmail();
    expect(await notifyNewOrder(randomUUID())).toBe(false);
  });

  /**
   * Acá el aviso falla en el `render` (no hay `react-dom/server` en los
   * tests), no en el envío: RF-30 pide que falle donde falle, no salga afuera.
   */
  test("pase lo que pase adentro, la orden queda y nadie ve una excepción", async () => {
    await setUpNotificationEmail();
    const orderId = await createTestOrder();

    expect(await notifyNewOrder(orderId)).toBe(false);

    const [row] = await db.execute<{ status: string }>(sql`
      SELECT status FROM orders WHERE id = ${orderId}`);
    expect(row.status).toBe("activa");
  });
});
