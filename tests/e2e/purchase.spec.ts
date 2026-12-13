import { expect, test } from "./support/test";

import { emailLink, clearMailbox } from "./support/mailbox";
import {
  testData,
  suffix,
  type Color,
  type TestProduct,
} from "./support/test-data";

/**
 * Registrarse, comprar y que el stock quede reservado (TS §17.2, caso 2).
 * **La cuenta se crea por la pantalla de alta** y se confirma con el enlace
 * del email: una creada por la API se saltearía lo que una compradora nueva
 * tiene que atravesar.
 *
 * Al final se mira la base: **la variante elegida queda con las unidades
 * reservadas** y la otra no. El aviso a la vendedora sale de verdad por
 * Resend, a la casilla de prueba.
 */

test.describe.configure({ mode: "serial" });

const db = testData();
const word = suffix();
const email = `e2e-compra-${word}@ejemplo.test`;
let keyboard: TestProduct;
let black: Color;
let white: Color;

test.beforeAll(async () => {
  const brand = `Teclas ${word}`;
  const brandId = await db.createBrand(brand);
  const categoryId = await db.createCategory(`Teclados ${word}`);
  white = await db.createColor(`Blanco ${word}`, "#FFFFFF");
  black = await db.createColor(`Negro ${word}`, "#111111");

  keyboard = await db.createProduct({
    name: `Teclado ${word}`,
    brand,
    brandId,
    categoryId,
    price: "24500.00",
    colors: [white, black],
    stock: 5,
  });

  await db.useTestNotificationEmail();
});

test.afterAll(async () => {
  const [profile] = await db.sql<{ id: string }[]>`
    SELECT id FROM user_profiles WHERE email = ${email}`;
  if (profile) db.trackUser(profile.id);
  await clearMailbox(email);
  await db.teardown();
});

test("comprador se registra, compra y el stock queda reservado", async ({
  page,
}) => {
  await page.goto("/registro");
  await page.getByLabel("Nombre").fill("Compradora");
  await page.getByLabel("Apellido").fill("De Prueba");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Teléfono").fill("2920 555555");
  // No sale del email: el indicador la daría por débil (#267).
  await page.getByLabel("Contraseña").fill("mate con bizcochitos");
  await page.getByRole("button", { name: "Crear cuenta" }).click();

  await expect(
    page.getByRole("heading", { name: "Revisá tu email" }),
  ).toBeVisible();

  await page.goto(await emailLink(email));
  await expect(page).toHaveURL(/\/mi-cuenta$/);

  // El color que no es el primero.
  await page.goto(`/productos/${keyboard.slug}?color=${black.slug}`);
  await expect(page.getByRole("radio", { name: black.name })).toBeChecked();
  await page.getByRole("button", { name: "Agregar uno" }).click();
  await page.getByRole("button", { name: "Agregá al carrito" }).click();
  await expect(page.getByText("Listo, tenés 2 en tu carrito.")).toBeVisible();

  await page.getByRole("link", { name: "Ver carrito" }).click();
  await expect(
    page.getByRole("spinbutton", { name: `Cantidad de ${keyboard.name}` }),
  ).toHaveValue("2");
  await page.getByRole("link", { name: "Continuar con el pedido" }).click();

  await expect(
    page.getByRole("heading", { level: 1, name: "Confirmá tu pedido" }),
  ).toBeVisible();
  const confirmButton = page.getByRole("button", { name: "Confirmar pedido" });
  await expect(confirmButton).toBeDisabled();

  await page.getByLabel("Nombre de la dirección").fill("Casa");
  await page.getByLabel("Calle").fill("Av. Siempreviva");
  await page.getByLabel("Altura").fill("742");
  await page.getByLabel("Localidad").selectOption("Viedma");
  await page.getByRole("button", { name: "Guardar dirección" }).click();

  const summary = page.getByRole("region", { name: "Resumen" });
  await expect(
    summary.getByText(`${black.name} · 2 × $ 24.500,00`),
  ).toBeVisible();
  await expect(summary.getByText("$ 49.000,00").last()).toBeVisible();

  await expect(confirmButton).toBeEnabled();
  await confirmButton.click();

  await page.waitForURL(/\/orden\/\d+$/);
  const orderNumber = new URL(page.url()).pathname.split("/").pop()!;

  await page.goto("/mi-cuenta/compras");
  await expect(page.getByText(`#${orderNumber}`).first()).toBeVisible();

  const [order] = await db.sql<
    { status: string; total: string; email: string }[]
  >`
    SELECT status, total, customer_email AS email
      FROM orders WHERE order_number = ${orderNumber}`;
  expect(order).toEqual({
    status: "activa",
    total: "49000.00",
    email,
  });

  const chosen = keyboard.variants.find((v) => v.color.id === black.id)!;
  const other = keyboard.variants.find((v) => v.color.id === white.id)!;
  const stock = await db.sql<
    { id: string; stock_total: number; reserved_stock: number }[]
  >`
    SELECT id, stock_total, reserved_stock FROM product_variants
     WHERE product_id = ${keyboard.id}`;
  const stockOf = (id: string) => stock.find((v) => v.id === id);
  expect(stockOf(chosen.id)).toMatchObject({
    stock_total: 5,
    reserved_stock: 2,
  });
  expect(stockOf(other.id)).toMatchObject({
    stock_total: 5,
    reserved_stock: 0,
  });

  const [{ lineCount }] = await db.sql<{ lineCount: number }[]>`
    SELECT count(*)::int AS "lineCount" FROM cart_items i
      JOIN carts c ON c.id = i.cart_id
      JOIN user_profiles u ON u.id = c.user_id
     WHERE u.email = ${email}`;
  expect(lineCount).toBe(0);
});
