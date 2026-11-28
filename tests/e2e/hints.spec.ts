import { expect, test, type Page } from "./support/test";

import { axeFindings } from "./support/accessibility";
import {
  testData,
  suffix,
  type Account,
  type Order,
} from "./support/test-data";
import { signIn } from "./support/session";

/**
 * Las guías de la tienda y del panel (FS RF-36, RF-37): **aparecen solas la
 * primera vez y nunca más**, el foco entra y vuelve a «Ayuda», y axe sobre
 * el globo, que `accesibilidad.spec` no ve.
 *
 * Los demás E2E arrancan con las guías vistas (`support/test.ts`); este no.
 */

test.describe.configure({ mode: "serial" });
test.use({ hintsSeen: false });

const db = testData();
let slug: string;
let productId: string;
let customer: Account;
let admin: Account;
let order: Order;
let returnId: string;

test.beforeAll(async () => {
  const word = suffix();
  const brand = `Teclas ${word}`;
  const brandId = await db.createBrand(brand);
  const categoryId = await db.createCategory(`Teclados ${word}`);
  const black = await db.createColor(`Negro ${word}`, "#111111");
  const white = await db.createColor(`Blanco ${word}`, "#FFFFFF");
  const keyboard = await db.createProduct({
    name: `Teclado ${word}`,
    brand,
    brandId,
    categoryId,
    price: "24500.00",
    colors: [black, white],
    stock: 5,
  });
  slug = keyboard.slug;
  productId = keyboard.id;

  customer = await db.createAccount("Compradora");
  order = await db.createOrder(customer, [
    {
      variant: keyboard.variants[0],
      product: keyboard,
      quantity: 1,
      price: "24500.00",
    },
  ]);

  // La guía de devoluciones necesita una, sobre una orden finalizada.
  admin = await db.createAccount("Administradora", "admin");
  const delivered = await db.createOrder(customer, [
    {
      variant: keyboard.variants[1],
      product: keyboard,
      quantity: 1,
      price: "24500.00",
    },
  ]);
  await db.sql`
    UPDATE orders SET status = 'finalizada', finalized_at = now()
     WHERE id = ${delivered.id}`;
  const [returnRow] = await db.sql<{ id: string }[]>`
    INSERT INTO returns (order_id, status, reason)
    VALUES (${delivered.id}, 'registrada', 'Le quedaba chico')
    RETURNING id`;
  returnId = returnRow.id;
  await db.sql`
    INSERT INTO return_items (return_id, order_item_id, quantity, restocks)
    SELECT ${returnId}, id, 1, true
      FROM order_items WHERE order_id = ${delivered.id}`;

  // El checkout sin nada en el carrito vuelve al carrito.
  const [cart] = await db.sql<{ id: string }[]>`
    INSERT INTO carts (user_id) VALUES (${customer.id}) RETURNING id`;
  await db.sql`
    INSERT INTO cart_items (cart_id, variant_id, quantity, last_seen_price)
    VALUES (${cart.id}, ${keyboard.variants[1].id}, 1, '24500.00')`;
});

test.afterAll(async () => {
  // La devolución traba el borrado de su orden (`restrict`).
  if (returnId) {
    await db.sql`DELETE FROM returns WHERE id = ${returnId}`;
  }
  await db.teardown();
});

const popover = (page: Page) => page.getByRole("dialog");

/**
 * **Con el fundido terminado**: a mitad, el globo es semitransparente y axe
 * mide el contraste contra lo que se ve a través.
 */
async function popoverAxe(page: Page): Promise<string[]> {
  // Solo las del globo: con sesión, la cara del encabezado se anima para
  // siempre y esperar a todas no terminaría nunca.
  await page.evaluate(() =>
    Promise.all(
      document
        .querySelector(".driver-popover")!
        .getAnimations()
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
  return axeFindings(page, ".driver-popover");
}

/**
 * El botón existe desde el servidor, así que verlo no alcanza: la guía se
 * decide en un efecto después de hidratar, y no deja rastro cuando decide no
 * abrirse. Un segundo cubre ese margen en `next dev` ya compilado.
 */
async function withoutGuide(page: Page): Promise<void> {
  await expect(page.getByRole("button", { name: "Ayuda" })).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(popover(page)).toBeHidden();
}

test("la ficha: aparece la primera vez, se recorre con teclado y no vuelve", async ({
  page,
}) => {
  await page.goto(`/productos/${slug}`);

  // Sin sesión el segundo paso habla de la cuenta, no del carrito.
  await expect(popover(page)).toHaveAccessibleName("Elegí tu color");
  await expect(page.getByRole("button", { name: "Siguiente" })).toBeFocused();
  expect(await popoverAxe(page)).toEqual([]);

  await page.keyboard.press("Enter");
  await expect(popover(page)).toHaveAccessibleName("Comprá con tu cuenta");

  await page.keyboard.press("Escape");
  await expect(popover(page)).toBeHidden();
  await expect(page.getByRole("button", { name: "Ayuda" })).toBeFocused();

  await page.reload();
  await withoutGuide(page);

  await page.getByRole("button", { name: "Ayuda" }).click();
  await expect(popover(page)).toHaveAccessibleName("Elegí tu color");

  for (let i = 0; i < 4; i++) {
    const done = page.getByRole("button", { name: "Listo" });
    if (await done.isVisible()) break;
    await page.getByRole("button", { name: "Siguiente" }).click();
  }
  await expect(popover(page)).toHaveAccessibleName("Acá no se paga nada");
  await page.getByRole("button", { name: "Listo" }).click();
  await expect(popover(page)).toBeHidden();
});

test("sin stock, la ficha no ofrece la guía", async ({ page }) => {
  const word = suffix();
  const brand = `Agotada ${word}`;
  const soldOut = await db.createProduct({
    name: `Agotado ${word}`,
    brand,
    brandId: await db.createBrand(brand),
    categoryId: await db.createCategory(`Agotados ${word}`),
    price: "24500.00",
    colors: [await db.createColor(`Gris ${word}`, "#888888")],
    stock: 0,
  });

  await page.goto(`/productos/${soldOut.slug}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ayuda" })).toBeHidden();
});

test("el globo entra a 320px sin desbordar", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(`/productos/${slug}`);

  await expect(popover(page)).toBeVisible();
  const box = await popover(page).boundingBox();
  expect(box?.x).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(320);
  expect(await popoverAxe(page)).toEqual([]);

  // Driver.js le escribe `display: block` en línea a la cruz: si le gana al
  // `inline-flex`, el ícono se va arriba a la izquierda.
  const close = page.getByRole("button", { name: "Cerrar la guía" });
  const circle = await close.boundingBox();
  const cross = await close.locator("svg").boundingBox();
  const center = (c: typeof cross) =>
    c ? [c.x + c.width / 2, c.y + c.height / 2] : [];
  const [cx, cy] = center(circle);
  const [ix, iy] = center(cross);
  expect(Math.abs(cx - ix)).toBeLessThanOrEqual(1);
  expect(Math.abs(cy - iy)).toBeLessThanOrEqual(1);

  await close.click();
  await expect(popover(page)).toBeHidden();
});

test("el checkout y «Mis compras» tienen la suya, una vez cada una", async ({
  page,
}) => {
  await signIn(page, customer);

  await page.goto("/checkout");
  await expect(popover(page)).toHaveAccessibleName("¿Envío o retiro?");
  await page.getByRole("button", { name: "Cerrar la guía" }).click();
  await expect(popover(page)).toBeHidden();

  await page.goto("/mi-cuenta/compras");
  await expect(popover(page)).toHaveAccessibleName("Todo lo que pediste");
  await page.keyboard.press("Escape");

  await page.goto(`/mi-cuenta/compras/${order.orderNumber}`);
  // El paso de WhatsApp se saltea si el stack no tiene número configurado.
  await expect(popover(page)).toHaveAccessibleName(
    /^(Seguimos por WhatsApp|¿Cambiaste de idea\?)$/,
  );
  expect(await popoverAxe(page)).toEqual([]);
  await page.keyboard.press("Escape");

  await page.goto("/checkout");
  await withoutGuide(page);
  await page.goto("/mi-cuenta/compras");
  await withoutGuide(page);
});

test("el panel: la orden activa, con teclado, y una vez cada pantalla", async ({
  page,
}) => {
  await signIn(page, admin);

  await page.goto(`/admin/ordenes/${order.orderNumber}`);
  await expect(popover(page)).toHaveAccessibleName("Ajustá cada producto");
  await expect(page.getByRole("button", { name: "Siguiente" })).toBeFocused();
  expect(await popoverAxe(page)).toEqual([]);

  // Recién con el foco de vuelta en «Siguiente» el paso está armado para
  // recibir la tecla.
  for (const title of [
    "¿Te pidió algo más?",
    "Avisale los cambios",
    "Cuando se resuelve",
  ]) {
    await expect(page.getByRole("button", { name: "Siguiente" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(popover(page)).toHaveAccessibleName(title);
  }
  await page.keyboard.press("Escape");
  await expect(popover(page)).toBeHidden();
  await expect(page.getByRole("button", { name: "Ayuda" })).toBeFocused();

  await page.goto("/admin/ordenes/nueva");
  await expect(popover(page)).toHaveAccessibleName("Lo que vendiste");
  await page.keyboard.press("Escape");

  await page.goto(`/admin/productos/${productId}`);
  await expect(popover(page)).toHaveAccessibleName("¿Cuánto podés vender?");
  await page.keyboard.press("Escape");

  await page.goto("/admin/devoluciones");
  await expect(popover(page)).toHaveAccessibleName("Cada una con su orden");
  await page.keyboard.press("Escape");

  await page.goto(`/admin/ordenes/${order.orderNumber}`);
  await withoutGuide(page);
  await page.goto("/admin/devoluciones");
  await withoutGuide(page);
});

test("en el panel, el globo pasa axe en oscuro y lleva su escala", async ({
  page,
}) => {
  await page.context().addInitScript(() => {
    localStorage.setItem("anavende:admin-theme", "dark");
  });
  await signIn(page, admin);

  await page.goto(`/admin/productos/${productId}`);
  await expect(popover(page)).toHaveAccessibleName("¿Cuánto podés vender?");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(".driver-popover")).toHaveAttribute(
    "data-scale",
    "admin",
  );
  expect(await popoverAxe(page)).toEqual([]);
});
