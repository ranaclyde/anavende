import { expect, test, type Locator, type Page } from "./support/test";

import {
  testData,
  suffix,
  type Account,
  type TestProduct,
} from "./support/test-data";
import { signIn } from "./support/session";

/**
 * Un corte de red al guardar no borra lo cargado (#248, TS §6.5): la acción
 * espera la red y se manda sola, con el aviso «Sin conexión» a la vista.
 */

test.describe.configure({ mode: "serial" });

const db = testData();
const word = suffix();
const brand = `Cortes ${word}`;
const category = `Antenas ${word}`;
let admin: Account;
let router: TestProduct;

test.beforeAll(async () => {
  await db.createBrand(brand);
  await db.createCategory(category);
  admin = await db.createAccount("Ana", "admin");
  router = await db.createProduct({
    name: `Router ${word}`,
    brand,
    brandId: await db.createBrand(`Redes ${word}`),
    categoryId: await db.createCategory(`Routers ${word}`),
    price: "30000.00",
    colors: [await db.createColor(`Blanco ${word}`, "#FAFAFA")],
    stock: 10,
  });
});

test.afterAll(async () => {
  await db.teardown();
});

async function choose(page: Page, selector: Locator, option: string) {
  await selector.click();
  await page.keyboard.type(option.slice(0, 5));
  await page.getByRole("option", { name: option }).click();
  await expect(selector).toContainText(option);
}

async function fillProduct(page: Page, name: string) {
  await page.goto("/admin/productos/nuevo");
  await page.getByRole("textbox", { name: "Nombre" }).fill(name);
  await choose(page, page.getByRole("combobox", { name: "Marca" }), brand);
  await choose(
    page,
    page.getByRole("combobox", { name: "Categoría" }),
    category,
  );
  await page.getByRole("textbox", { name: "Precio" }).fill("15000");
}

test("sin red, crear un producto espera y se crea al volver", async ({
  page,
  context,
}) => {
  const name = `Antena ${word}`;
  await signIn(page, admin);
  await fillProduct(page, name);

  await context.setOffline(true);
  await page.getByRole("button", { name: "Crear producto" }).click();

  await expect(page.getByText("Sin conexión")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Nombre" })).toHaveValue(name);
  expect(new URL(page.url()).pathname).toBe("/admin/productos/nuevo");

  await context.setOffline(false);

  await page.waitForURL(/\/admin\/productos\/[0-9a-f-]{36}\?agregar=color$/, {
    timeout: 20_000,
  });
  db.trackProduct(new URL(page.url()).pathname.split("/").pop()!);
  await expect(page.getByText("Sin conexión")).toBeHidden();
});

test("sin red, cerrar la página pide confirmar", async ({ page, context }) => {
  await signIn(page, admin);
  await fillProduct(page, `Antena cerrada ${word}`);

  await context.setOffline(true);
  await page.getByRole("button", { name: "Crear producto" }).click();
  await expect(page.getByText("Sin conexión")).toBeVisible();

  const asked = new Promise<string>((resolve) => {
    page.once("dialog", (dialog) => {
      resolve(dialog.type());
      void dialog.dismiss();
    });
  });
  await page.close({ runBeforeUnload: true });
  expect(await asked).toBe("beforeunload");

  await context.setOffline(false);
});

/**
 * La clave de la orden manual se renueva al crearla (TS §8.5): volver atrás
 * puede traer la pantalla de la caché, y con la clave vieja la venta
 * siguiente devolvería la orden anterior sin guardarse.
 */
test("volver atrás después de cargar una orden y cargar otra crea otra", async ({
  page,
}) => {
  async function load(buyer: string): Promise<string> {
    await page.getByRole("textbox", { name: "A nombre de" }).fill(buyer);
    await page.getByRole("textbox", { name: "Teléfono" }).fill("2920 55 5555");
    await page.getByRole("button", { name: "Agregar productos" }).click();
    const picker = page.getByRole("dialog");
    await picker
      .getByRole("textbox", { name: "Buscar un producto" })
      .fill(word);
    await picker
      .getByRole("button", { name: new RegExp(`Router ${word}`) })
      .click();
    await page.keyboard.press("Escape");
    await expect(picker).toBeHidden();
    await page.getByRole("button", { name: "Cargar la orden" }).click();
    await page.waitForURL(/\/admin\/ordenes\/\d+$/);
    return new URL(page.url()).pathname.split("/").pop()!;
  }

  await signIn(page, admin);
  await page.goto("/admin/ordenes/nueva");
  const first = await load("Marta");

  await page.goBack();
  await page.waitForURL(/\/admin\/ordenes\/nueva$/);
  const second = await load("Julio");

  expect(second).not.toBe(first);
  await expect(page.getByText("Julio").first()).toBeVisible();
});

/**
 * Mientras espera la red, un diálogo que guarda no se cierra: cerrado y
 * vuelto a abrir, el segundo envío llevaría otra clave y, al volver la red,
 * se mandarían los dos (TS §8.5).
 */
test("sin red, los diálogos que guardan no se cierran", async ({
  page,
  context,
}) => {
  const buyer = await db.createAccount("Compradora");
  const active = await db.createOrder(buyer, [
    {
      product: router,
      variant: router.variants[0],
      quantity: 1,
      price: "30000.00",
    },
  ]);
  const sold = await db.createOrder(buyer, [
    {
      product: router,
      variant: router.variants[0],
      quantity: 1,
      price: "30000.00",
    },
  ]);
  await db.sql`
    UPDATE orders SET status = 'finalizada', finalized_at = now()
     WHERE id = ${sold.id}`;
  await db.sql`
    UPDATE product_variants
       SET reserved_stock = reserved_stock - 1, stock_total = stock_total - 1
     WHERE id = ${router.variants[0].id}`;

  await signIn(page, admin);

  await page.goto(`/admin/ordenes/${active.orderNumber}`);
  await page.getByRole("button", { name: "Agregar un producto" }).click();
  const add = page.getByRole("dialog");
  await add.getByRole("textbox", { name: "Buscar un producto" }).fill(word);
  await add.getByRole("button", { name: new RegExp(`Router ${word}`) }).click();
  await context.setOffline(true);
  await add.getByRole("button", { name: "Agregar a la orden" }).click();
  await expect(page.getByText("Sin conexión")).toBeVisible();
  await page.keyboard.press("Escape");
  // Pasada la animación de salida (DR §8: 300 ms como mucho).
  await page.waitForTimeout(500);
  await expect(add).toBeVisible();
  await context.setOffline(false);
  await expect(add).toBeHidden({ timeout: 20_000 });

  await page.goto(`/admin/ordenes/${sold.orderNumber}`);
  await page.getByRole("button", { name: "Registrar devolución" }).click();
  const back = page.getByRole("dialog");
  await back
    .getByRole("textbox", { name: "Motivo de la devolución" })
    .fill("No le servía");
  await context.setOffline(true);
  await back.getByRole("button", { name: "Registrar la devolución" }).click();
  await expect(page.getByText("Sin conexión")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  await expect(back).toBeVisible();
  await context.setOffline(false);
  await expect(back).toBeHidden({ timeout: 20_000 });

  // `teardown` no borra devoluciones, y la orden no se borra con una encima.
  await db.sql`
    DELETE FROM stock_movements WHERE return_id IN (
      SELECT id FROM returns WHERE order_id = ${sold.id})`;
  await db.sql`DELETE FROM returns WHERE order_id = ${sold.id}`;
});
