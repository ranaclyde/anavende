import { expect, test } from "./support/test";

import { axeFindings } from "./support/accessibility";
import { testData, suffix, type TestProduct } from "./support/test-data";
import { signIn } from "./support/session";

/**
 * Comprar sin teléfono en la cuenta (alta con Google, §13.4): el checkout lo
 * pide, la orden no sale sin él, y ofrece guardarlo en la cuenta con la
 * casilla marcada. Marcada, el aviso de «Mi cuenta» se va; desmarcada, sigue.
 */

test.describe.configure({ mode: "serial" });

const db = testData();
const word = suffix();
let mouse: TestProduct;

test.beforeAll(async () => {
  const brand = `Ratones ${word}`;
  const brandId = await db.createBrand(brand);
  const categoryId = await db.createCategory(`Mouses ${word}`);
  const black = await db.createColor(`Negro ${word}`, "#111111");
  mouse = await db.createProduct({
    name: `Mouse ${word}`,
    brand,
    brandId,
    categoryId,
    price: "15000.00",
    colors: [black],
    stock: 10,
  });
  await db.useTestNotificationEmail();
});

test.afterAll(async () => {
  await db.teardown();
});

async function accountWithoutPhoneAndCart(name: string) {
  const account = await db.createAccount(name);
  await db.sql`UPDATE user_profiles SET phone = NULL WHERE id = ${account.id}`;
  const [cart] = await db.sql<{ id: string }[]>`
    INSERT INTO carts (user_id) VALUES (${account.id}) RETURNING id`;
  await db.sql`
    INSERT INTO cart_items (cart_id, variant_id, quantity, last_seen_price)
    VALUES (${cart.id}, ${mouse.variants[0]!.id}, 1, '15000.00')`;
  return account;
}

async function accountPhone(id: string) {
  const [row] = await db.sql<{ phone: string | null }[]>`
    SELECT phone FROM user_profiles WHERE id = ${id}`;
  return row?.phone;
}

test("con la casilla marcada, el teléfono queda en la cuenta", async ({
  page,
}) => {
  const account = await accountWithoutPhoneAndCart(`Marcada${word}`);
  await signIn(page, account);
  await page.goto("/checkout");

  const phone = page
    .getByRole("region", { name: "Tus datos" })
    .getByLabel("Teléfono", { exact: true });
  await expect(phone).toHaveValue("");
  const save = page.getByRole("checkbox", {
    name: "Guardar este teléfono en mi cuenta",
  });
  await expect(save).toBeChecked();
  expect(await axeFindings(page)).toEqual([]);

  await page.getByRole("radio", { name: /Lo retiro/ }).click();
  const confirm = page.getByRole("button", { name: "Confirmar pedido" });
  // Sin teléfono no sale.
  await expect(confirm).toBeDisabled();

  await phone.fill("2920 555555");
  await confirm.click();
  await page.waitForURL(/\/orden\/\d+$/);

  expect(await accountPhone(account.id)).toBe("+5492920555555");
  await page.goto("/mi-cuenta");
  await expect(
    page.getByRole("region", { name: "Completá tus datos" }),
  ).toHaveCount(0);
});

test("desmarcada, la orden sale y la cuenta sigue sin teléfono", async ({
  page,
}) => {
  const account = await accountWithoutPhoneAndCart(`Desmarcada${word}`);
  await signIn(page, account);
  await page.goto("/checkout");

  await page
    .getByRole("checkbox", { name: "Guardar este teléfono en mi cuenta" })
    .click();
  await page.getByRole("radio", { name: /Lo retiro/ }).click();
  await page
    .getByRole("region", { name: "Tus datos" })
    .getByLabel("Teléfono", { exact: true })
    .fill("2920 444444");
  await page.getByRole("button", { name: "Confirmar pedido" }).click();
  await page.waitForURL(/\/orden\/\d+$/);

  const [order] = await db.sql<{ phone: string }[]>`
    SELECT customer_phone AS phone FROM orders
     WHERE user_id = ${account.id}`;
  expect(order?.phone).toBe("+5492920444444");
  expect(await accountPhone(account.id)).toBeNull();

  await page.goto("/mi-cuenta");
  await expect(
    page.getByRole("region", { name: "Completá tus datos" }),
  ).toBeVisible();
});

test("con teléfono en la cuenta, no se ofrece la casilla", async ({ page }) => {
  const account = await db.createAccount(`Contel${word}`);
  const [cart] = await db.sql<{ id: string }[]>`
    INSERT INTO carts (user_id) VALUES (${account.id}) RETURNING id`;
  await db.sql`
    INSERT INTO cart_items (cart_id, variant_id, quantity, last_seen_price)
    VALUES (${cart.id}, ${mouse.variants[0]!.id}, 1, '15000.00')`;
  await signIn(page, account);
  await page.goto("/checkout");

  await expect(
    page
      .getByRole("region", { name: "Tus datos" })
      .getByLabel("Teléfono", { exact: true }),
  ).toHaveValue("2920555555");
  await expect(
    page.getByRole("checkbox", { name: "Guardar este teléfono en mi cuenta" }),
  ).toHaveCount(0);
});
