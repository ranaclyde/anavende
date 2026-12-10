import { expect, test, type Locator } from "./support/test";

import { suffix, testData, type Account } from "./support/test-data";
import { signIn } from "./support/session";

/**
 * Los avisos de los formularios del panel (DR §6.6, #254): aparecen al
 * guardar y se van al corregir el campo, sin volver a guardar.
 */

test.describe.configure({ mode: "serial" });

const db = testData();
const word = suffix();
let admin: Account;
let customer: Account;

test.beforeAll(async () => {
  admin = await db.createAccount("Ana", "admin");
  customer = await db.createAccount("Compradora");
});

test.afterAll(async () => {
  await db.teardown();
});

test.beforeEach(async ({ page }) => {
  await signIn(page, admin);
});

/**
 * Guarda con `bad`, ve el aviso del campo y lo corrige con `good`: el aviso
 * se va sin volver a guardar.
 */
async function expectErrorClears({
  field,
  bad,
  good,
  message,
  save,
}: {
  field: Locator;
  bad: string;
  good: string;
  message: string | RegExp;
  save: Locator;
}) {
  await field.fill(bad);
  await save.click();

  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(field).toBeFocused();
  const describedBy = await field.getAttribute("aria-describedby");
  const error = field.page().locator(`[id="${describedBy}"]`);
  await expect(error).toHaveRole("alert");
  await expect(error).toContainText(message);

  await field.fill(good);
  await expect(field).not.toHaveAttribute("aria-invalid", "true");
  await expect(error).toBeHidden();
}

test("bloquear una cuenta: el motivo", async ({ page }) => {
  await page.goto(`/admin/usuarios/${customer.id}`);
  await page.getByRole("button", { name: "Bloquear la cuenta" }).click();
  const dialog = page.getByRole("dialog");

  await expectErrorClears({
    field: dialog.getByLabel("¿Por qué la bloqueás?"),
    bad: "   ",
    good: "Pedidos sin retirar.",
    message: "Escribí el motivo",
    save: dialog.getByRole("button", { name: "Sí, bloquear" }),
  });
  await dialog.getByRole("button", { name: "Dejarlo como está" }).click();
});

void word;
