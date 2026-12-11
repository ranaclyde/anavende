import { expect, test, type Locator, type Page } from "./support/test";

import { testData, suffix, type Account } from "./support/test-data";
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

test.beforeAll(async () => {
  await db.createBrand(brand);
  await db.createCategory(category);
  admin = await db.createAccount("Ana", "admin");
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
