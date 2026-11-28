import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterEach, expect, test } from "vitest";

import { db } from "@/db";
import { createOrderFromCart } from "@/modules/orders/create";
import { cleanCatalog, createVariant } from "@/tests/support/catalog";
import {
  addToCart,
  cleanCustomers,
  createCustomer,
} from "@/tests/support/customers";
import { cleanOrders } from "@/tests/support/orders";

/** Los usuarios no se eliminan — TS §5.6. */

afterEach(async () => {
  await cleanOrders();
  await cleanCustomers();
  await cleanCatalog();
});

async function deleteIdentity(userId: string): Promise<unknown> {
  return db
    .execute(sql`DELETE FROM auth.users WHERE id = ${userId}`)
    .then(() => null)
    .catch((e: unknown) => e);
}

test("un comprador con órdenes no se puede borrar, y el error dice por qué", async () => {
  const customer = await createCustomer();
  const { variantId } = await createVariant({ total: 10 });
  await addToCart(customer.cartId, variantId, 2);

  const { orderId } = await createOrderFromCart({
    userId: customer.userId,
    idempotencyKey: randomUUID(),
    delivery: { kind: "envio", addressId: customer.addressId },
    customerName: "Compradora de prueba",
    customerEmail: "compradora@ejemplo.test",
    customerPhone: "+5491155550000",
    expected: [{ variantId, unitPrice: "1000.00", quantity: 2 }],
  });

  const failure = await deleteIdentity(customer.userId);

  // 23503 es violación de clave foránea; Drizzle envuelve el error de
  // Postgres, así que el código vive en `cause`.
  const cause = (failure as { cause?: { code?: string; message?: string } })
    .cause;
  expect(cause?.code).toBe("23503");
  expect(cause?.message).toContain("orders");

  // Y no se llevó nada por delante: ni la orden ni el perfil.
  const [{ n: orders }] = await db.execute<{ n: number }>(sql`
    SELECT count(*)::int AS n FROM orders WHERE id = ${orderId}`);
  expect(orders).toBe(1);

  const [{ n: profiles }] = await db.execute<{ n: number }>(sql`
    SELECT count(*)::int AS n FROM user_profiles WHERE id = ${customer.userId}`);
  expect(profiles).toBe(1);
});

test("un usuario sin órdenes sí se borra, y hace falta que sea así", async () => {
  // La compensación de §13.4 paso 3 borra la identidad si falla el alta del
  // perfil: bloquear TODO borrado dejaría identidades sin perfil.
  const customer = await createCustomer();

  expect(await deleteIdentity(customer.userId)).toBeNull();

  const [{ n }] = await db.execute<{ n: number }>(sql`
    SELECT count(*)::int AS n FROM user_profiles WHERE id = ${customer.userId}`);
  expect(n).toBe(0);
});

test("borrarlo se lleva su carrito y sus direcciones, no su historial", async () => {
  // Lo que cuelga del perfil y no es historia sí va en cascada.
  const customer = await createCustomer();

  await deleteIdentity(customer.userId);

  const [{ n }] = await db.execute<{ n: number }>(sql`
    SELECT ((SELECT count(*) FROM carts     WHERE user_id = ${customer.userId})
          + (SELECT count(*) FROM addresses WHERE user_id = ${customer.userId})
           )::int AS n`);
  expect(n).toBe(0);
});
