import { expect, test, type Page } from "./support/test";

import { emailLink, clearMailbox } from "./support/mailbox";
import { testData, suffix, type Account } from "./support/test-data";
import { signIn } from "./support/session";

/**
 * Recuperar la contraseña sin decir si el email existe (FS RF-05, RF-06).
 *
 * El pedido pasa por una Server Action: lo que más se puede romper es que el
 * enlace del email deje de abrir la sesión, y por eso se recorre entero.
 *
 * La pantalla dice lo mismo para un email que no existe y al pedir dos veces
 * seguidas, que es el freno que GoTrue solo le pone a una cuenta que existe.
 *
 * El doble pedido va **después** de seguir el enlace: en el stack local la
 * plantilla usa PKCE y el segundo pedido reemplaza la clave de la cookie. La
 * de producción usa `token_hash` y no depende de eso.
 *
 * El freno es de un minuto en producción (`GOTRUE_SMTP_MAX_FREQUENCY`) y de
 * un segundo en el stack local (`max_frequency`): acá el segundo pedido
 * puede caer adentro o no, y el freno se comprobó a mano.
 */

test.describe.configure({ mode: "serial" });

const db = testData();
const nonexistent = `e2e-nadie-${suffix()}@ejemplo.test`;
let account: Account;

test.beforeAll(async () => {
  account = await db.createAccount("Olvidadiza");
});

test.afterAll(async () => {
  await clearMailbox(account.email);
  await db.teardown();
});

async function requestLink(page: Page, email: string) {
  await page.goto("/recuperar");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Mandame el enlace" }).click();
  await expect(page.getByText("Revisá tu email")).toBeVisible();
}

test("recupera la contraseña con el enlace del email", async ({
  page,
  browser,
}) => {
  await requestLink(page, account.email);

  await page.goto(await emailLink(account.email));
  await expect(page).toHaveURL(/\/recuperar\/nueva-contrasena/);

  const newPassword = `Nueva-${suffix()}-${suffix()}`;
  await page.getByLabel("Contraseña nueva").fill(newPassword);
  await page.getByLabel("Repetila").fill(newPassword);
  await page.getByRole("button", { name: "Guardar contraseña" }).click();
  await expect(page).toHaveURL(/\/mi-cuenta/);

  const other = await (await browser.newContext()).newPage();
  try {
    await signIn(other, { ...account, password: newPassword });
    await expect(other).not.toHaveURL(/\/ingresar/);
  } finally {
    await other.context().close();
  }
});

test("dice lo mismo exista o no, y al pedir dos veces seguidas", async ({
  page,
}) => {
  await requestLink(page, nonexistent);
  await requestLink(page, account.email);
  await requestLink(page, account.email);

  await expect(emailLink(nonexistent)).rejects.toThrow(/No llegó/);
});

test("con una sesión abierta normalmente, no se define sin el enlace", async ({
  page,
}) => {
  // La pantalla no pide la contraseña actual: lo que la reemplaza es haber
  // llegado por el enlace del email. Con una sesión de contraseña, la acción
  // se niega y la contraseña queda como estaba.
  const other = await db.createAccount("Sesionada");
  await signIn(page, other);

  await page.goto("/recuperar/nueva-contrasena");
  const newPassword = `Nueva-${suffix()}-${suffix()}`;
  await page.getByLabel("Contraseña nueva").fill(newPassword);
  await page.getByLabel("Repetila").fill(newPassword);
  await page.getByRole("button", { name: "Guardar contraseña" }).click();

  await expect(
    page.getByText(/El enlace para definir la contraseña venció/),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/recuperar\/nueva-contrasena/);
});
