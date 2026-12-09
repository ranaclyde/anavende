import { expect, test } from "./support/test";

import { testData, suffix } from "./support/test-data";
import { signIn } from "./support/session";

/**
 * La bienvenida de la cuenta nueva de Google (§13.4): sale una vez, sin
 * frenar nada, y lleva a «Mis datos». Google no se recorre en local: el
 * estado se arma como lo deja la vuelta, con el perfil sin teléfono y la
 * cookie que pide la bienvenida.
 */

const db = testData();
const word = suffix();

test.afterAll(async () => {
  await db.teardown();
});

test("la bienvenida sale una vez y lleva a completar los datos", async ({
  page,
  baseURL,
}) => {
  const account = await db.createAccount(`Bienvenida${word}`);
  await db.sql`UPDATE user_profiles SET phone = NULL WHERE id = ${account.id}`;
  // Antes de ingresar: la vuelta de Google la deja junto con la sesión, y
  // el ingreso aterriza en la tienda.
  await page
    .context()
    .addCookies([{ name: "bienvenida", value: "1", url: baseURL! }]);
  await signIn(page, account);

  const toast = page.getByRole("listitem").filter({
    hasText: `¡Hola, Bienvenida${word}!`,
  });
  await expect(toast).toBeVisible();
  await expect(
    toast.getByText("Revisá que tu nombre esté bien y sumá tu teléfono."),
  ).toBeVisible();

  await toast.getByRole("button", { name: "Completar mis datos" }).click();
  await page.waitForURL((url) => url.pathname === "/mi-cuenta");

  await page.goto("/");
  await expect(page.getByText(`¡Hola, Bienvenida${word}!`)).toHaveCount(0);
});
