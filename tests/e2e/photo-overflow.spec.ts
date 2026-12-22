import { expect, test } from "./support/test";
import sharp from "sharp";

import { axeFindings } from "./support/accessibility";
import {
  testData,
  suffix,
  type Color,
  type Account,
  type TestProduct,
} from "./support/test-data";
import { signIn } from "./support/session";

/**
 * Con más de seis fotos, la columna de la ficha muestra cinco miniaturas y un
 * casillero «+N» que abre el visor en la sexta; el visor las muestra todas en
 * una tira (DESIGN-REFERENCE §6.8).
 */

const db = testData();
const word = suffix();
let admin: Account;
let black: Color;
let product: TestProduct;

test.beforeAll(async () => {
  const brand = `Marca ${word}`;
  const brandId = await db.createBrand(brand);
  const categoryId = await db.createCategory(`Categoria ${word}`);
  black = await db.createColor(`Negro ${word}`, "#111111");
  product = await db.createProduct({
    name: `Mouse ${word}`,
    brand,
    brandId,
    categoryId,
    price: "18500.00",
    colors: [black],
    stock: 5,
  });
  admin = await db.createAccount("Ana", "admin");
});

test.afterAll(async () => {
  await db.teardown();
});

function photo(background: string): Promise<Buffer> {
  return sharp({
    create: { width: 600, height: 600, channels: 3, background },
  })
    .png()
    .toBuffer();
}

test("siete fotos: cinco miniaturas, «+2» y el visor con las siete", async ({
  page,
}) => {
  test.setTimeout(120_000);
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
  const colors = ["#cc2222", "#22cc22", "#2222cc", "#cccc22", "#cc22cc"];
  const files = await Promise.all(
    [...colors, "#22cccc", "#888888"].map(async (c, i) => ({
      name: `${i + 1}.png`,
      mimeType: "image/png",
      buffer: await photo(c),
    })),
  );
  await row.locator("input[type=file]").setInputFiles(files);
  await expect(
    row.getByRole("button", {
      name: `Opciones de la imagen 7 de ${black.name}`,
    }),
  ).toBeVisible({ timeout: 90_000 });

  await page.goto(`/productos/${product.slug}`);
  const description = `${product.name} ${product.brand}, ${black.name.toLowerCase()}`;
  for (let i = 1; i <= 5; i++) {
    await expect(
      page.getByRole("button", { name: `Ver la foto ${i} de ${description}` }),
    ).toBeVisible();
  }
  await expect(
    page.getByRole("button", { name: `Ver la foto 6 de ${description}` }),
  ).toHaveCount(0);
  const more = page.getByRole("button", {
    name: `Ver las 7 fotos de ${description} en grande`,
  });
  await expect(more).toContainText("+2");

  // Con el teclado: es un botón más de la columna.
  await more.focus();
  await page.keyboard.press("Enter");
  const viewer = page.getByRole("dialog", {
    name: `${description} — foto 6 de 7`,
  });
  await expect(viewer).toBeVisible();
  await expect(viewer.getByText("6 de 7", { exact: true })).toBeVisible();
  await expect(
    viewer.getByRole("button", { name: /^Ver la foto \d de / }),
  ).toHaveCount(7);
  expect(await axeFindings(page, '[role="dialog"]')).toEqual([]);

  await viewer
    .getByRole("button", { name: `Ver la foto 7 de ${description}` })
    .click();
  const last = page.getByRole("dialog", {
    name: `${description} — foto 7 de 7`,
  });
  await expect(last).toBeVisible();
  // Una flecha apagada no hace nada: el clic no llega al fondo, que cierra.
  await last
    .getByRole("button", { name: "Foto siguiente" })
    .click({ force: true });
  await expect(last).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();

  // La séptima sigue elegida: el casillero que la contiene queda marcado.
  await expect(more).toHaveAttribute("aria-current", "true");
  // El foco vuelve a quien abrió el visor.
  await expect(more).toBeFocused();
});
