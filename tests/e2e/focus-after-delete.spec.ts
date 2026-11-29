import { expect, test } from "./support/test";

import { testData, suffix } from "./support/test-data";
import { signIn } from "./support/session";

/**
 * El diálogo devuelve el foco al botón que lo abrió, pero tras borrar la fila
 * ese botón ya no existe: `useFocusReturn` lo pasa a la siguiente. Se
 * prueba con marcas, el borrado más simple; los demás usan el mismo diálogo.
 */

const db = testData();

test.afterAll(async () => {
  await db.teardown();
});

test("borrar una marca deja el foco en la fila siguiente", async ({ page }) => {
  const word = suffix();
  // Las dos primeras del listado, una abajo de la otra.
  await db.createBrand(`Aaa ${word}`);
  await db.createBrand(`Aab ${word}`);
  const admin = await db.createAccount("Ana", "admin");

  await signIn(page, admin);
  await page.goto("/admin/catalogo/marcas", { waitUntil: "networkidle" });

  const deleteButton = page.getByRole("button", {
    name: new RegExp(`^Borrar .*Aaa ${word}$`),
  });
  await deleteButton.focus();
  await page.keyboard.press("Enter");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Borrar", exact: true })
    .click();

  await expect(deleteButton).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: new RegExp(`Aab ${word}$`) }).first(),
  ).toBeFocused();
});
