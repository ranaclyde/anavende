import { expect, test } from "./support/test";

import { axeFindings } from "./support/accessibility";
import { testData, suffix, type Account } from "./support/test-data";
import { signIn } from "./support/session";

/**
 * El SKU: no se repite dentro de la marca, la ficha lo muestra con «Copiar»
 * y la tienda lo encuentra.
 */

const db = testData();
const word = suffix();
// Un sufijo propio: con el de los nombres, la búsqueda por parecido trae
// todos los productos del test y no solo los que tienen el SKU.
const sku = `SKU-${suffix()}`;
const brand = `Marca ${word}`;
let admin: Account;
let product: { id: string; slug: string };
let twin: { id: string };
let otherBrandProduct: { slug: string };
let single: { id: string; slug: string };

test.beforeAll(async () => {
  const brandId = await db.createBrand(brand);
  const otherBrand = `Otra ${word}`;
  const otherBrandId = await db.createBrand(otherBrand);
  const categoryId = await db.createCategory(`Categoria ${word}`);
  const black = await db.createColor(`Negro ${word}`, "#111111");
  product = await db.createProduct({
    name: `Teclado ${word}`,
    brand,
    brandId,
    categoryId,
    price: "24500.00",
    colors: [black],
    stock: 5,
  });
  twin = await db.createProduct({
    name: `Mouse ${word}`,
    brand,
    brandId,
    categoryId,
    price: "9000.00",
    colors: [black],
    stock: 5,
  });
  // El mismo código en otra marca es válido: lo que no se repite es el par.
  // En minúsculas, para que el índice tenga que compararlo sin mayúsculas.
  otherBrandProduct = await db.createProduct({
    name: `Auricular ${word}`,
    brand: otherBrand,
    brandId: otherBrandId,
    categoryId,
    price: "15000.00",
    colors: [black],
    stock: 5,
    sku: sku.toLowerCase(),
  });
  single = await db.createProduct({
    name: `Memoria ${word}`,
    brand,
    brandId,
    categoryId,
    price: "18000.00",
    colors: [],
    stock: 0,
  });
  await db.createSingleVariant(single.id);
  admin = await db.createAccount("Ana", "admin");
});

test.afterAll(async () => {
  await db.teardown();
});

test("el SKU se guarda, no se repite en la marca y la tienda lo muestra y lo encuentra", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() =>
    localStorage.setItem(
      "anavende:ayudas:v1",
      JSON.stringify(["panel-producto", "ficha"]),
    ),
  );
  await signIn(page, admin);
  await page.goto(`/admin/productos/${product.id}`);

  await page.getByRole("textbox", { name: /SKU/ }).fill(sku);
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page).toHaveURL(/\/admin\/productos$/);

  await page.goto(`/admin/productos?q=${sku}`);
  await expect(page.getByText(`Teclado ${word}`).first()).toBeVisible();

  // En la misma marca no se repite, ni cambiando las mayúsculas.
  await page.goto(`/admin/productos/${twin.id}`);
  await page.getByRole("textbox", { name: /SKU/ }).fill(sku.toLowerCase());
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(
    page.getByText("Ya hay un producto de esa marca con ese SKU.").first(),
  ).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/admin/productos/${twin.id}`));

  await page.goto(`/productos/${product.slug}`);
  const header = page
    .locator("header")
    .filter({ has: page.getByRole("heading", { level: 1 }) })
    .filter({ visible: true });
  await expect(header.getByText(`SKU: ${sku}`)).toBeVisible();
  // `accessibility.spec.ts` usa productos sin SKU y no lo ve.
  expect(await axeFindings(page, "header")).toEqual([]);
  await header.getByRole("button", { name: "Copiar SKU" }).click();
  await expect(header.getByText("Copiado", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(sku);
  expect(await axeFindings(page, "header")).toEqual([]);

  // Lo encuentra en las dos marcas: el código es el mismo.
  await page.goto(`/productos?q=${sku}`);
  await expect(page.getByRole("status")).toHaveText("2 productos");
  const results = page.getByRole("region", { name: "Resultados" });
  await expect(
    results.getByRole("heading", { level: 3, name: `Teclado ${word}` }),
  ).toBeVisible();

  await page.goto(`/productos/${otherBrandProduct.slug}`);
  await expect(
    page.getByText(`SKU: ${sku.toLowerCase()}`).filter({ visible: true }),
  ).toBeVisible();
});

test("sin SKU no hay renglón, y el color único se dice", async ({ page }) => {
  await page.goto(`/productos/${single.slug}`);
  const header = page
    .locator("header")
    .filter({ has: page.getByRole("heading", { level: 1 }) })
    .filter({ visible: true });
  await expect(header.getByText(brand, { exact: true })).toBeVisible();
  await expect(header.getByText(/SKU/)).toHaveCount(0);
  await expect(
    page.getByText("Color: Único").filter({ visible: true }),
  ).toBeVisible();
});
