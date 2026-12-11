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
let product: TestProduct;

test.beforeAll(async () => {
  await db.createBrand(brand);
  await db.createCategory(category);
  admin = await db.createAccount("Ana", "admin");
  product = await db.createProduct({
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
