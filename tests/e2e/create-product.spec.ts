import { expect, test, type Locator, type Page } from "./support/test";
import sharp from "sharp";

import {
  testData,
  suffix,
  type Color,
  type Account,
} from "./support/test-data";
import { signIn } from "./support/session";

/**
 * La administradora carga un producto con dos colores y **una foto de verdad
 * en cada uno**, y aparece publicado en la tienda (TS §17.2, caso 3).
 */

test.describe.configure({ mode: "serial" });

const db = testData();
const word = suffix();
const name = `Mouse ${word}`;
const brand = `Punteros ${word}`;
let admin: Account;
let red: Color;
let green: Color;

test.beforeAll(async () => {
  await db.createBrand(brand);
  await db.createCategory(`Mouses ${word}`);
  red = await db.createColor(`Rojo ${word}`, "#CC2222");
  green = await db.createColor(`Verde ${word}`, "#22AA44");
  admin = await db.createAccount("Ana", "admin");
});

test.afterAll(async () => {
  await db.teardown();
});

/** Un PNG liso de 800 × 800: alcanza para que sharp tenga qué achicar. */
function photo(background: string): Promise<Buffer> {
  return sharp({
    create: { width: 800, height: 800, channels: 3, background },
  })
    .png()
    .toBuffer();
}

/** La lista va por portal: se busca en la página y no dentro del diálogo. */
async function choose(page: Page, selector: Locator, option: string) {
  await selector.click();
  await page.keyboard.type(option.slice(0, 5));
  await page.getByRole("option", { name: option }).click();
  await expect(selector).toContainText(option);
}

async function addColor(page: Page, color: Color, stock: number) {
  const dialog = page.getByRole("dialog", { name: "Agregar un color" });
  await choose(
    page,
    dialog.getByRole("combobox", { name: "Color", exact: true }),
    color.name,
  );
  await dialog.getByRole("textbox", { name: "Stock" }).fill(String(stock));
  await dialog.getByRole("button", { name: "Agregar" }).click();
  await expect(dialog).toBeHidden();

  const photos = page
    .getByRole("region", { name: "Colores y stock" })
    .getByRole("listitem")
    .filter({ hasText: `${color.name} ` })
    .first()
    .getByRole("button", { name: /imágenes a/ });
  await expect(photos).toBeFocused();
  await expect(photos).toBeInViewport();
}

async function uploadPhoto(page: Page, color: Color, background: string) {
  const row = page
    .getByRole("region", { name: "Colores y stock" })
    .getByRole("listitem")
    .filter({ hasText: `${color.name} ` })
    .first();
  await row.locator("input[type=file]").setInputFiles({
    name: "foto.png",
    mimeType: "image/png",
    buffer: await photo(background),
  });
  await expect(
    row.getByRole("button", {
      name: `Opciones de la imagen 1 de ${color.name}`,
    }),
  ).toBeVisible({ timeout: 30_000 });
}

test("la administradora carga un producto y aparece publicado", async ({
  page,
  browser,
}) => {
  await signIn(page, admin);

  await page.goto("/admin/productos/nuevo");
  await page.getByRole("textbox", { name: "Nombre" }).fill(name);
  await choose(page, page.getByRole("combobox", { name: "Marca" }), brand);
  await choose(
    page,
    page.getByRole("combobox", { name: "Categoría" }),
    `Mouses ${word}`,
  );
  await page.getByRole("textbox", { name: "Precio" }).fill("15000");
  await page.getByRole("button", { name: "Crear producto" }).click();

  await page.waitForURL(/\/admin\/productos\/[0-9a-f-]{36}\?agregar=color$/);
  const productId = new URL(page.url()).pathname.split("/").pop()!;
  db.trackProduct(productId);

  // El diálogo del primer color se abre solo al llegar.
  await addColor(page, red, 3);
  await uploadPhoto(page, red, "#CC2222");

  await page.getByRole("button", { name: "Agregar color" }).click();
  await addColor(page, green, 2);
  await uploadPhoto(page, green, "#22AA44");

  const variants = await db.sql<
    { color: string; stock_total: number; photos: number }[]
  >`
    SELECT c.name AS color, v.stock_total, count(i.id)::int AS photos
      FROM product_variants v
      JOIN products p ON p.id = v.product_id
      JOIN colors c ON c.id = v.color_id
      LEFT JOIN variant_images i ON i.variant_id = v.id
     WHERE p.id = ${productId} AND p.is_active
     GROUP BY c.name, v.stock_total
     ORDER BY c.name`;
  expect(variants).toEqual([
    { color: red.name, stock_total: 3, photos: 1 },
    { color: green.name, stock_total: 2, photos: 1 },
  ]);

  const visitor = await (await browser.newContext()).newPage();
  try {
    await visitor.goto(`/productos?q=${word}`);
    const results = visitor.getByRole("region", { name: "Resultados" });
    await expect(visitor.getByRole("status")).toHaveText("1 producto");
    await results.getByRole("link", { name, exact: true }).click();

    await expect(
      visitor.getByRole("heading", { level: 1, name }),
    ).toBeVisible();
    await expect(visitor.getByRole("radio")).toHaveCount(2);

    for (const [color, available] of [
      [red, "3 disponibles"],
      [green, "2 disponibles"],
    ] as const) {
      await visitor
        .locator("label", {
          has: visitor.getByRole("radio", { name: color.name }),
        })
        .click();
      await expect(visitor.getByText(available)).toBeVisible();

      // Que cargó: un `<img>` con un archivo que no está en el storage
      // también tiene `alt`.
      const image = visitor
        .getByRole("list", {
          name: `Fotos de ${name} ${brand}, ${color.name.toLowerCase()}`,
        })
        .getByRole("img")
        .first();
      await expect(image).toBeVisible();
      await expect
        .poll(() =>
          image.evaluate(
            (img: HTMLImageElement) => img.complete && img.naturalWidth,
          ),
        )
        .toBeGreaterThan(0);
    }
  } finally {
    await visitor.context().close();
  }
});
