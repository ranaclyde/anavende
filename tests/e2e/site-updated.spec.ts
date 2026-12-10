import { expect, test, type Page } from "./support/test";

import { testData, suffix, type Account } from "./support/test-data";
import { signIn } from "./support/session";

/**
 * Un despliegue con el panel abierto: la página tiene los códigos de las
 * Server Actions del build anterior y guardar falla con
 * `UnrecognizedActionError`. Se simula sin otro build, cambiándole al pedido
 * el código por uno que no existe: el servidor contesta lo mismo que en
 * producción.
 */

test.describe.configure({ mode: "serial" });

const db = testData();
const word = suffix();
const name = `Teclado ${word}`;
const brand = `Teclas ${word}`;
let admin: Account;

test.beforeAll(async () => {
  await db.createBrand(brand);
  await db.createCategory(`Teclados ${word}`);
  admin = await db.createAccount("Ana", "admin");
});

test.afterAll(async () => {
  await db.teardown();
});

async function simulateDeploy(page: Page, path: string) {
  await page.route(`**${path}`, async (route) => {
    const request = route.request();
    if (request.method() !== "POST" || !request.headers()["next-action"]) {
      return route.continue();
    }
    await route.continue({
      headers: { ...request.headers(), "next-action": "00".repeat(21) },
    });
  });
}

test("lo cargado en un producto sobrevive a la recarga", async ({ page }) => {
  await signIn(page, admin);
  await page.goto("/admin/productos/nuevo");

  await page.getByRole("textbox", { name: "Nombre" }).fill(name);
  const selector = page.getByRole("combobox", { name: "Marca" });
  await selector.click();
  await page.keyboard.type(brand.slice(0, 5));
  await page.getByRole("option", { name: brand }).click();
  // Completo: si no, el navegador frena el envío antes de llegar al servidor
  // (DR §6.6).
  const category = page.getByRole("combobox", { name: "Categoría" });
  await category.click();
  await page.keyboard.type("Tecla");
  await page.getByRole("option", { name: `Teclados ${word}` }).click();
  await page.getByRole("textbox", { name: "Precio" }).fill("25000");
  const description = page.getByRole("textbox", {
    name: "Descripción del producto",
  });
  await description.click();
  await page.keyboard.type("Mecánico y liviano");

  await simulateDeploy(page, "/admin/productos/nuevo");
  await page.getByRole("button", { name: "Crear producto" }).click();

  const notice = page
    .getByRole("listitem")
    .filter({ hasText: "Se actualizó AnaVende" });
  await expect(notice).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Nombre" })).toHaveValue(name);

  // El navegador pregunta si salir con cambios sin guardar.
  page.once("dialog", (dialog) => dialog.accept());
  await notice.getByRole("button", { name: "Recargar" }).click();

  await expect(
    page.getByRole("status").filter({ hasText: "Recuperamos lo que" }),
  ).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Nombre" })).toHaveValue(name);
  await expect(page.getByRole("textbox", { name: "Precio" })).toHaveValue(
    "25000",
  );
  await expect(selector).toContainText(brand);
  await expect(category).toContainText(`Teclados ${word}`);
  await expect(description).toContainText("Mecánico y liviano");

  await page.unrouteAll();
  await page.getByRole("button", { name: "Crear producto" }).click();
  await page.waitForURL(/\/admin\/productos\/[0-9a-f-]{36}\?agregar=color$/);
  db.trackProduct(new URL(page.url()).pathname.split("/").pop()!);

  // Guardado, deja de ser un borrador.
  await page.goto("/admin/productos/nuevo");
  await expect(page.getByRole("textbox", { name: "Nombre" })).toHaveValue("");
  await expect(page.getByText("Recuperamos lo que")).toHaveCount(0);
});

test("la pantalla de error dice que se actualizó y recarga", async ({
  page,
}) => {
  await signIn(page, admin);
  await page.goto("/admin/legales/garantias");

  const text = page.getByRole("textbox", { name: /^Texto de/ });
  await text.click();
  await page.keyboard.press("End");
  await page.keyboard.type(" ");

  await simulateDeploy(page, "/admin/legales/garantias");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: /^Guardar/ }).click();

  await expect(
    page.getByRole("heading", { name: "Se actualizó AnaVende" }),
  ).toBeVisible();
  await expect(page.getByText("Algo falló de nuestro lado")).toHaveCount(0);

  await page.unrouteAll();
  await page.getByRole("button", { name: "Recargar" }).click();
  await expect(text).toBeVisible();
});
