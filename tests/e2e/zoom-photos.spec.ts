import { expect, test } from "./support/test";
import sharp from "sharp";

import { axeFindings } from "./support/accessibility";
import {
  testData,
  suffix,
  type Color,
  type Account,
} from "./support/test-data";
import { signIn } from "./support/session";

/**
 * En el panel, las fotos de un color se ven en grande con el visor de la
 * ficha, en la versión `detail` y no la miniatura.
 */

const db = testData();
const word = suffix();
let admin: Account;
let black: Color;
let product: { id: string };

test.beforeAll(async () => {
  const brand = `Marca ${word}`;
  const brandId = await db.createBrand(brand);
  const categoryId = await db.createCategory(`Categoria ${word}`);
  black = await db.createColor(`Negro ${word}`, "#111111");
  product = await db.createProduct({
    name: `Teclado ${word}`,
    brand,
    brandId,
    categoryId,
    price: "24500.00",
    colors: [black],
    stock: 5,
  });
  admin = await db.createAccount("Ana", "admin");
});

test.afterAll(async () => {
  await db.teardown();
});

/** Más grande que la pantalla, para el zoom. */
function photo(background: string): Promise<Buffer> {
  return sharp({
    create: { width: 1600, height: 1600, channels: 3, background },
  })
    .png()
    .toBuffer();
}

test("las fotos de un color se ven en grande desde la miniatura y desde el menú", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "anavende:ayudas:v1",
      JSON.stringify(["panel-producto", "ficha"]),
    ),
  );
  await signIn(page, admin);
  await page.goto(`/admin/productos/${product.id}`);

  const row = page
    .getByRole("region", { name: "Colores y stock" })
    .getByRole("listitem")
    .filter({ hasText: `${black.name} ` })
    .first();
  await row.locator("input[type=file]").setInputFiles([
    { name: "a.png", mimeType: "image/png", buffer: await photo("#cc2222") },
    { name: "b.png", mimeType: "image/png", buffer: await photo("#2222cc") },
  ]);
  const options = (n: number) =>
    row.getByRole("button", {
      name: `Opciones de la imagen ${n} de ${black.name}`,
    });
  await expect(options(2)).toBeVisible({ timeout: 30_000 });

  await options(1).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();

  await row.getByRole("listitem").first().locator("img").click();
  const viewer = page.getByRole("dialog", {
    name: `${black.name} — foto 1 de 2`,
  });
  await expect(viewer).toBeVisible();
  await expect(viewer.locator("img[src*='-detail']")).toHaveCount(1);
  expect(await axeFindings(page, '[role="dialog"]')).toEqual([]);

  await page.keyboard.press("ArrowRight");
  await expect(
    page.getByRole("dialog", { name: `${black.name} — foto 2 de 2` }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();

  // Desde el menú, para quien usa el teclado.
  await options(2).click();
  await page.getByRole("menuitem", { name: "Ver más grande" }).click();
  await expect(
    page.getByRole("dialog", { name: `${black.name} — foto 2 de 2` }),
  ).toBeVisible();
  await page.keyboard.press("Escape");

  await options(2).click();
  await page.getByRole("menuitem", { name: "Hacer principal" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
});
