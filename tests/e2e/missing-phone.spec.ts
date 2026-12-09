import { expect, test } from "./support/test";

import { axeFindings } from "./support/accessibility";
import { testData, suffix } from "./support/test-data";
import { signIn } from "./support/session";

/**
 * La cuenta de Google sin teléfono (§13.4): «Mi cuenta» la avisa en todas sus
 * secciones, con el nombre a la vista, y el aviso se va al cargar el teléfono
 * en «Mis datos». Nada más se frena.
 */

const db = testData();
const word = suffix();

test.afterAll(async () => {
  await db.teardown();
});

test("sin teléfono, «Mi cuenta» lo pide hasta que se carga", async ({
  page,
}) => {
  const account = await db.createAccount(`Sintel${word}`);
  await db.sql`UPDATE user_profiles SET phone = NULL WHERE id = ${account.id}`;
  await signIn(page, account);

  await page.goto("/mi-cuenta/compras");
  const notice = page.getByRole("region", { name: "Completá tus datos" });
  await expect(notice).toBeVisible();
  await expect(notice).toContainText(`¿Te llamás Sintel${word} De Prueba?`);

  await notice.getByRole("link", { name: "Completar mis datos" }).click();
  await page.waitForURL((url) => url.pathname === "/mi-cuenta");
  // Arriba: el enlace baja hasta «Mis datos» y el encabezado fijo taparía el
  // aviso, que axe cuenta como un blanco demasiado chico.
  await page.evaluate(() => window.scrollTo(0, 0));
  expect(await axeFindings(page)).toEqual([]);

  // Corregir el nombre no pide el teléfono.
  await page.getByLabel("Apellido").fill("Prueba Corregida");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Listo, guardamos tus datos.")).toBeVisible();
  await expect(notice).toBeVisible();

  await page.getByLabel("Teléfono").fill("2920 555555");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Listo, guardamos tus datos.")).toBeVisible();
  await expect(notice).toHaveCount(0);

  const [row] = await db.sql<{ phone: string | null }[]>`
    SELECT phone FROM user_profiles WHERE id = ${account.id}`;
  expect(row?.phone).toBe("+5492920555555");
});

test("con teléfono, no hay aviso", async ({ page }) => {
  const account = await db.createAccount(`Contel${word}`);
  await signIn(page, account);

  await page.goto("/mi-cuenta");
  await expect(
    page.getByRole("region", { name: "Completá tus datos" }),
  ).toHaveCount(0);
});
