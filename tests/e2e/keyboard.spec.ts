import { expect, test, type Locator, type Page } from "./support/test";

import {
  testData,
  suffix,
  type Color,
  type Account,
  type TestProduct,
} from "./support/test-data";

/**
 * Una compra entera sin mouse (DESIGN-REFERENCE §9): **solo Tab, flechas,
 * Enter y espacio**, ni un `click()`. En cada parada del Tab se mira que el
 * foco se vea, que es lo que axe no puede revisar.
 */

test.describe.configure({ mode: "serial" });

const db = testData();
let customer: Account;
let keyboard: TestProduct;
let black: Color;

test.beforeAll(async () => {
  const word = suffix();
  const brand = `Teclas ${word}`;
  const brandId = await db.createBrand(brand);
  const categoryId = await db.createCategory(`Teclados ${word}`);
  const white = await db.createColor(`Blanco ${word}`, "#FFFFFF");
  black = await db.createColor(`Negro ${word}`, "#111111");
  keyboard = await db.createProduct({
    name: `Teclado ${word}`,
    brand,
    brandId,
    categoryId,
    price: "24500.00",
    colors: [white, black],
    stock: 5,
  });

  customer = await db.createAccount("Compradora");
  await db.sql`
    INSERT INTO addresses
      (user_id, label, recipient_name, phone, street, number,
       city, province, postal_code, is_default)
    VALUES
      (${customer.id}, 'Casa', 'Compradora De Prueba', '+5492920555555',
       'Av. Siempreviva', '742', 'Viedma', 'Río Negro', '8500', true)`;
  await db.useTestNotificationEmail();
});

test.afterAll(async () => {
  await db.teardown();
});

const unfocused: string[] = [];

/**
 * El contorno transparente de `globals.css` no cuenta: es para el alto
 * contraste de Windows y en la pantalla no se ve. Un control escondido (un
 * radio en su tarjeta) pinta el foco en la tarjeta: se miran los dos de
 * arriba.
 */
async function visibleFocus(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null;
    if (!active || active === document.body) return null;
    // El iframe de Turnstile vive en un shadow DOM cerrado: desde afuera el
    // foco se ve como un `<div>` vacío al lado del token.
    if (active.parentElement?.querySelector('[name="cf-turnstile-response"]'))
      return null;

    const hasFocusRing = (el: Element) => {
      const s = getComputedStyle(el);
      const hasOutline =
        s.outlineStyle !== "none" &&
        s.outlineWidth !== "0px" &&
        !/rgba\(0, 0, 0, 0\)|transparent/.test(s.outlineColor);
      return s.boxShadow !== "none" || hasOutline;
    };

    let el: Element | null = active;
    for (let i = 0; el && i < 3; i++, el = el.parentElement) {
      if (hasFocusRing(el)) return null;
    }
    const name =
      active.getAttribute("aria-label") ??
      active.textContent?.trim().slice(0, 40) ??
      "";
    return `${location.pathname}: <${active.tagName.toLowerCase()}> «${name}»`;
  });
}

async function tabUntil(page: Page, target: Locator, limit = 80) {
  for (let i = 0; i < limit; i++) {
    await page.keyboard.press("Tab");
    const missing = await visibleFocus(page);
    if (missing && !unfocused.includes(missing)) unfocused.push(missing);
    if (await target.evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error(`El Tab no llegó en ${limit} pasos a ${target}`);
}

test("una compra entera con el teclado, con el foco a la vista", async ({
  page,
}) => {
  await page.goto("/ingresar");
  await tabUntil(page, page.getByLabel("Email"));
  await page.keyboard.type(customer.email);
  await tabUntil(page, page.getByLabel("Contraseña"));
  await page.keyboard.type(customer.password);
  const signInButton = page.getByRole("button", { name: "Ingresar" });
  await expect(signInButton).toBeEnabled(); // espera el token de Turnstile
  await tabUntil(page, signInButton);
  await page.keyboard.press("Enter");
  await page.waitForURL((url) => !url.pathname.startsWith("/ingresar"));

  await page.goto(`/productos/${keyboard.slug}`);
  const first = page.getByRole("radio", {
    name: keyboard.variants[0].color.name,
  });
  await expect(first).toBeChecked();
  await tabUntil(page, first);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: black.name })).toBeChecked();

  await tabUntil(page, page.getByRole("button", { name: "Agregar uno" }));
  await page.keyboard.press("Enter");
  await tabUntil(page, page.getByRole("button", { name: "Agregá al carrito" }));
  await page.keyboard.press("Enter");
  await expect(page.getByText("Listo, tenés 2 en tu carrito.")).toBeVisible();

  await tabUntil(page, page.getByRole("link", { name: "Ver carrito" }));
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/carrito$/);

  const continueLink = page.getByRole("link", {
    name: "Continuar con el pedido",
  });
  await tabUntil(page, continueLink);
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/checkout$/);

  const confirmButton = page.getByRole("button", { name: "Confirmar pedido" });
  await expect(confirmButton).toBeEnabled();
  await tabUntil(page, confirmButton);
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/orden\/\d+$/);

  const orderNumber = new URL(page.url()).pathname.split("/").pop()!;
  const [order] = await db.sql<{ total: string }[]>`
    SELECT total FROM orders WHERE order_number = ${orderNumber}`;
  expect(order.total).toBe("49000.00");

  expect(unfocused, "paradas del Tab sin foco visible").toEqual([]);
});
