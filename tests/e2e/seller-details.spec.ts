import { expect, test } from "./support/test";

import { testData, type Account } from "./support/test-data";
import { signIn } from "./support/session";

/**
 * Quién vende, de punta a punta (RF-29, #246). Los datos y el texto de
 * «Términos» son de toda la tienda: se anotan como estaban y se dejan igual.
 */

test.describe.configure({ mode: "serial" });

const db = testData();
let admin: Account;
let before: Record<string, string | null>;
let terms: string;

const ARCA_HTML = `<a href="http://qr.afip.gob.ar/?qr=PruebaE2E_1" target="_F960AFIPInfo"><img src="http://www.afip.gob.ar/images/f960/DATAWEB.jpg" border="0"></a>`;

test.beforeAll(async () => {
  admin = await db.createAccount("Ana", "admin");

  const [row] = await db.sql<Record<string, string | null>[]>`
    SELECT seller_name, seller_tax_id, seller_address, data_fiscal_url
      FROM site_settings WHERE id = 1`;
  if (!row) throw new Error("La base local no tiene fila en `site_settings`.");
  before = row;
  await db.sql`
    UPDATE site_settings
       SET seller_name = NULL, seller_tax_id = NULL,
           seller_address = NULL, data_fiscal_url = NULL
     WHERE id = 1`;

  const [page] = await db.sql<{ content: string }[]>`
    SELECT content FROM legal_pages WHERE slug = 'terminos'`;
  terms = page.content;
  await db.sql`
    UPDATE legal_pages
       SET content = ${"### Quién vende\n\n\\[quien-vende]\n\n### Uso del sitio\n\nTexto."}
     WHERE slug = 'terminos'`;
});

test.afterAll(async () => {
  await db.sql`UPDATE site_settings SET ${db.sql(before)} WHERE id = 1`;
  await db.sql`UPDATE legal_pages SET content = ${terms} WHERE slug = 'terminos'`;
  await db.teardown();
});

test("sin datos, la página legal no muestra la tarjeta ni el atajo", async ({
  page,
}) => {
  await page.goto("/legales/terminos");

  await expect(
    page.getByRole("heading", { name: "Quién vende" }),
  ).toBeVisible();
  await expect(page.getByText("[quien-vende]")).toHaveCount(0);
  await expect(page.getByText("Razón social")).toHaveCount(0);
  // Sin enlace, el pie no muestra Data Fiscal.
  await expect(page.locator('footer a[href*="qr.afip.gob.ar"]')).toHaveCount(0);
});

test("un CUIT con el dígito mal se rechaza al lado del campo", async ({
  page,
}) => {
  await signIn(page, admin);
  await page.goto("/admin/legales/quien-vende");

  await page.getByLabel("Razón social o nombre").fill("Ana Prueba");
  await page.getByLabel("CUIT").fill("20-12345678-5");
  await page.getByLabel("Domicilio").fill("San Martín 100, Viedma");
  await page.getByRole("button", { name: "Guardar datos" }).click();

  await expect(page.getByLabel("CUIT")).toHaveAttribute("aria-invalid", "true");
  await expect(
    page.getByText("El CUIT no es válido: revisá los números."),
  ).toBeVisible();
});

test("se cargan con el teclado, el HTML de ARCA queda como enlace, y la tienda los muestra", async ({
  page,
}) => {
  await signIn(page, admin);
  await page.goto("/admin/legales/quien-vende");

  await page.getByLabel("Razón social o nombre").focus();
  await page.keyboard.type("Ana Prueba");
  await page.keyboard.press("Tab");
  await page.keyboard.type("20-12345678-6");
  await page.keyboard.press("Tab");
  await page.keyboard.type("San Martín 100, Viedma");
  await page.keyboard.press("Tab");
  await page.keyboard.insertText(ARCA_HTML);
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Guardar datos" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(page.getByLabel(/Data Fiscal/)).toHaveValue(
    "http://qr.afip.gob.ar/?qr=PruebaE2E_1",
  );
  await page.reload();
  await expect(page.getByLabel("CUIT")).toHaveValue("20-12345678-6");

  await page.goto("/legales/terminos");
  const card = page.locator("dl");
  await expect(card.getByText("Ana Prueba")).toBeVisible();
  await expect(card.getByText("20-12345678-6")).toBeVisible();
  await expect(card.getByText("San Martín 100, Viedma")).toBeVisible();
  await expect(page.getByText("[quien-vende]")).toHaveCount(0);

  // El pie: solo el logo de Data Fiscal, que abre ARCA en otra pestaña.
  const footer = page.locator("footer");
  const dataFiscal = footer.getByRole("link", { name: /Data Fiscal/ });
  await expect(dataFiscal).toHaveAttribute(
    "href",
    "http://qr.afip.gob.ar/?qr=PruebaE2E_1",
  );
  await expect(dataFiscal).toHaveAttribute("target", "_blank");
  await expect(footer.getByText("San Martín 100, Viedma")).toHaveCount(0);
});

test("a 320 px, la página legal con la tarjeta no desborda", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/legales/terminos");

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("en la computadora ancha, quién vende sigue igual al cambiar de solapa", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await signIn(page, admin);
  await page.goto("/admin/legales/terminos");

  const name = page.getByLabel("Razón social o nombre");
  await name.fill("Sin guardar todavía");
  await page.getByRole("link", { name: "Cómo comprar" }).click();
  await page.waitForURL("**/admin/legales/como-comprar");

  await expect(name).toHaveValue("Sin guardar todavía");
  await expect(page.getByRole("link", { name: "Quién vende" })).toBeHidden();
});
