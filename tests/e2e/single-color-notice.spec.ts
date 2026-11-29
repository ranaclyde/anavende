import { expect, test } from "./support/test";

import { testData, suffix, type Account } from "./support/test-data";
import { signIn } from "./support/session";

/**
 * En una categoría donde casi todo tiene color, un producto con la variante
 * «Único» muestra un aviso, y al editarla la ayuda explica cuándo usarla.
 */

const db = testData();
const word = suffix();
const category = `Teclados ${word}`;
let admin: Account;
let single: { id: string };

test.beforeAll(async () => {
  const brand = `Marca ${word}`;
  const brandId = await db.createBrand(brand);
  const categoryId = await db.createCategory(category);
  const black = await db.createColor(`Negro ${word}`, "#111111");
  for (let i = 0; i < 3; i++) {
    await db.createProduct({
      name: `Teclado ${i} ${word}`,
      brand,
      brandId,
      categoryId,
      price: "24500.00",
      colors: [black],
      stock: 2,
    });
  }
  single = await db.createProduct({
    name: `Teclado único ${word}`,
    brand,
    brandId,
    categoryId,
    price: "24500.00",
    colors: [],
    stock: 0,
  });
  await db.createSingleVariant(single.id);
  admin = await db.createAccount("Ana", "admin");
});

test.afterAll(async () => {
  await db.teardown();
});

test("un «Único» entre productos con color avisa, y la ayuda dice cuándo usarlo", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "anavende:ayudas:v1",
      JSON.stringify(["panel-producto", "ficha"]),
    ),
  );
  await signIn(page, admin);
  await page.goto(`/admin/productos/${single.id}`);

  await expect(
    page.getByText(
      `Casi todo en ${category} tiene color. Con «Único», este producto no aparece al filtrar por color.`,
    ),
  ).toBeVisible();

  await page.getByRole("button", { name: "Editar Único" }).click();
  await expect(
    page.getByText("Solo si el color no importa, como en una memoria RAM."),
  ).toBeVisible();
});
