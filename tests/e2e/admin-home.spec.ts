import { expect, test } from "./support/test";

import { testData, type Account } from "./support/test-data";
import { signIn } from "./support/session";

/**
 * El inicio del panel (RF-14, DR §6.9): saluda con el nombre de pila y lleva
 * a las tres altas sin pasar por el menú. Los accesos se recorren con el
 * teclado, como pide el issue #264.
 */

const db = testData();
let admin: Account;

test.beforeAll(async () => {
  admin = await db.createAccount("Ana", "admin");
});

test.afterAll(async () => {
  await db.teardown();
});

test("saluda con el nombre de pila", async ({ page }) => {
  await signIn(page, admin);
  await page.goto("/admin");

  await expect(
    page.getByRole("heading", { level: 1, name: "Hola, Ana" }),
  ).toBeVisible();
  await expect(page.getByText("¿Qué hacemos hoy?")).toBeVisible();
});

for (const { name, path, heading } of [
  {
    name: "Nuevo producto",
    path: "/admin/productos/nuevo",
    heading: "Nuevo producto",
  },
  { name: "Nueva orden", path: "/admin/ordenes/nueva", heading: "Nueva orden" },
  {
    name: "Nueva cuenta",
    path: "/admin/usuarios/nuevo",
    heading: "Nueva cuenta",
  },
]) {
  test(`«${name}» lleva al alta con el teclado`, async ({ page }) => {
    await signIn(page, admin);
    await page.goto("/admin");

    const shortcuts = page.getByRole("region", { name: "Crear" });
    const link = shortcuts.getByRole("link", { name: new RegExp(`^${name}`) });

    // Desde el título de «Crear», el Tab llega al acceso sin pasar por otra
    // cosa que los accesos anteriores.
    await shortcuts.getByRole("heading", { name: "Crear" }).click();
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press("Tab");
      if (await link.evaluate((el) => el === document.activeElement)) break;
    }
    await expect(link).toBeFocused();

    await page.keyboard.press("Enter");
    await page.waitForURL(`**${path}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
  });
}
