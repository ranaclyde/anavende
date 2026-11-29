import { expect, test } from "./support/test";

import {
  testData,
  suffix,
  type Account,
  type Order,
  type TestProduct,
} from "./support/test-data";
import { signIn } from "./support/session";

/**
 * Finalizar una orden descuenta bien el stock (TS §17.2, caso 4; §8.3). Los
 * dos renglones llevan cantidades distintas (2 y 1): con iguales, un
 * descuento que tomara la cantidad del renglón equivocado pasaría igual. Un
 * tercer color que no está en la orden tiene que quedar igual.
 */

test.describe.configure({ mode: "serial" });

const db = testData();
const word = suffix();
let admin: Account;
let chair: TestProduct;
let order: Order;

test.beforeAll(async () => {
  const brand = `Asientos ${word}`;
  const brandId = await db.createBrand(brand);
  const categoryId = await db.createCategory(`Sillas ${word}`);
  const colors = [
    await db.createColor(`Gris ${word}`, "#888888"),
    await db.createColor(`Azul ${word}`, "#2244AA"),
    await db.createColor(`Ocre ${word}`, "#CC9933"),
  ];
  chair = await db.createProduct({
    name: `Silla ${word}`,
    brand,
    brandId,
    categoryId,
    price: "90000.00",
    colors,
    stock: 5,
  });

  admin = await db.createAccount("Ana", "admin");
  const customer = await db.createAccount("Compradora");
  const [gray, blue] = chair.variants;
  order = await db.createOrder(customer, [
    { product: chair, variant: gray, quantity: 2, price: "90000.00" },
    { product: chair, variant: blue, quantity: 1, price: "90000.00" },
  ]);
});

test.afterAll(async () => {
  await db.teardown();
});

async function stock() {
  const rows = await db.sql<
    { id: string; stock_total: number; reserved_stock: number }[]
  >`
    SELECT id, stock_total, reserved_stock FROM product_variants
     WHERE product_id = ${chair.id}`;
  return Object.fromEntries(
    rows.map((f) => [
      f.id,
      { total: f.stock_total, reserved: f.reserved_stock },
    ]),
  );
}

test("la administradora finaliza una orden y el stock se descuenta", async ({
  page,
}) => {
  const [gray, blue, ochre] = chair.variants;

  expect(await stock()).toEqual({
    [gray.id]: { total: 5, reserved: 2 },
    [blue.id]: { total: 5, reserved: 1 },
    [ochre.id]: { total: 5, reserved: 0 },
  });

  await signIn(page, admin);
  await page.goto(`/admin/ordenes/${order.orderNumber}`);
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: `Orden #${order.orderNumber}`,
    }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Finalizar", exact: true }).click();
  const dialog = page.getByRole("dialog", {
    name: `Finalizar la orden #${order.orderNumber}`,
  });
  await expect(dialog.getByRole("listitem")).toHaveCount(2);
  await dialog.getByRole("button", { name: "Finalizar la orden" }).click();
  await expect(dialog).toBeHidden();

  await expect(page.getByText("Finalizada").first()).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Finalizar", exact: true }),
  ).toHaveCount(0);

  const [{ status }] = await db.sql<{ status: string }[]>`
    SELECT status FROM orders WHERE id = ${order.id}`;
  expect(status).toBe("finalizada");

  expect(await stock()).toEqual({
    [gray.id]: { total: 3, reserved: 0 },
    [blue.id]: { total: 4, reserved: 0 },
    [ochre.id]: { total: 5, reserved: 0 },
  });

  const movements = await db.sql<{ variant_id: string; quantity: number }[]>`
    SELECT variant_id, quantity FROM stock_movements
     WHERE order_id = ${order.id} AND type = 'venta'`;
  expect(
    Object.fromEntries(movements.map((a) => [a.variant_id, a.quantity])),
  ).toEqual({ [gray.id]: -2, [blue.id]: -1 });
});
