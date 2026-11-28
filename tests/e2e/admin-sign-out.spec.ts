import { expect, test, type Page } from "./support/test";

import { testData, type Account } from "./support/test-data";
import { signIn } from "./support/session";

/**
 * Cerrar sesión desde el pie del menú del panel, en sus dos formas
 * (escritorio y teléfono): el botón es el mismo pero se llega distinto. Se
 * mira que la sesión **se cerró de verdad**.
 */

const db = testData();
let admin: Account;

test.beforeAll(async () => {
  admin = await db.createAccount("Ana", "admin");
});

test.afterAll(async () => {
  await db.teardown();
});

async function expectSignedOut(page: Page) {
  await page.waitForURL((url) => url.pathname === "/");
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/ingresar/);
}

test("sale desde el menú de escritorio", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await signIn(page, admin);
  await page.goto("/admin");

  await page
    .getByRole("complementary", { name: "Secciones del panel" })
    .getByRole("button", { name: "Cerrar sesión" })
    .click();

  await expectSignedOut(page);
});

test("sale desde el menú del teléfono", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, admin);
  await page.goto("/admin");

  await page.getByRole("button", { name: "Abrir el menú" }).click();
  await page
    .getByRole("complementary", { name: "Secciones del panel" })
    .getByRole("button", { name: "Cerrar sesión" })
    .click();

  await expectSignedOut(page);
});
