import { expect, test, type Browser } from "./support/test";

import { testData, type Account } from "./support/test-data";
import { signIn } from "./support/session";

/**
 * El usuario bloqueado ve el motivo al intentar entrar (TS §17.2, caso 5).
 * GoTrue solo contesta `user_banned`; el motivo está en
 * `user_profiles.ban_reason` y lo busca la aplicación.
 *
 * El control de antes del bloqueo está porque una contraseña mal armada en el
 * test también la dejaría afuera.
 */

test.describe.configure({ mode: "serial" });

const db = testData();
const reason =
  "Tres pedidos confirmados que nunca se retiraron. Escribinos para reactivarla.";
let admin: Account;
let customer: Account;

test.beforeAll(async () => {
  admin = await db.createAccount("Ana", "admin");
  customer = await db.createAccount("Compradora");
});

test.afterAll(async () => {
  await db.teardown();
});

async function otherBrowser(browser: Browser) {
  return (await browser.newContext()).newPage();
}

test("la administradora bloquea y la compradora ve el motivo", async ({
  page,
  browser,
}) => {
  const before = await otherBrowser(browser);
  await signIn(before, customer);
  await before.context().close();

  await signIn(page, admin);
  await page.goto(`/admin/usuarios/${customer.id}`);
  await page.getByRole("button", { name: "Bloquear la cuenta" }).click();

  const dialog = page.getByRole("dialog", {
    name: `Bloquear la cuenta de ${customer.name}`,
  });
  await dialog.getByLabel("¿Por qué la bloqueás?").fill(reason);
  await dialog.getByRole("button", { name: "Sí, bloquear" }).click();
  await expect(dialog).toBeHidden();

  const [profile] = await db.sql<
    { is_banned: boolean; ban_reason: string; banned_by: string }[]
  >`
    SELECT is_banned, ban_reason, banned_by FROM user_profiles
     WHERE id = ${customer.id}`;
  expect(profile).toEqual({
    is_banned: true,
    ban_reason: reason,
    banned_by: admin.id,
  });

  const after = await otherBrowser(browser);
  try {
    await after.goto("/ingresar");
    await after.getByLabel("Email").fill(customer.email);
    await after.getByLabel("Contraseña").fill(customer.password);
    await after.getByRole("button", { name: "Ingresar" }).click();

    await expect(after.getByText("Tu cuenta está bloqueada")).toBeVisible();
    await expect(after.getByText(`Motivo registrado: ${reason}`)).toBeVisible();
    await expect(after).toHaveURL(/\/ingresar/);

    await after.goto("/mi-cuenta");
    await expect(after).toHaveURL(/\/ingresar/);
  } finally {
    await after.context().close();
  }
});
