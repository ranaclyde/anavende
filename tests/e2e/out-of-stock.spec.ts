import { expect, test } from "./support/test";

import { testData, suffix, type TestProduct } from "./support/test-data";

/**
 * Sin stock, el botón principal dice «Consultar disponibilidad» y no lleva
 * aclaración debajo. El aire hasta «Guardar / Compartir» tiene que ser el
 * mismo que en la ficha con stock.
 */

const db = testData();
const word = suffix();
let soldOut: TestProduct;
let inStock: TestProduct;

test.beforeAll(async () => {
  const brand = `Marca ${word}`;
  const base = {
    brand,
    brandId: await db.createBrand(brand),
    categoryId: await db.createCategory(`Categoria ${word}`),
    price: "24500.00",
    colors: [await db.createColor(`Gris ${word}`, "#888888")],
  };
  soldOut = await db.createProduct({
    ...base,
    name: `Agotado ${word}`,
    stock: 0,
  });
  inStock = await db.createProduct({
    ...base,
    name: `Con stock ${word}`,
    stock: 5,
  });
});

test.afterAll(async () => {
  await db.teardown();
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("anavende:ayudas:v1", JSON.stringify(["ficha"])),
  );
});

/**
 * Los px entre el borde de abajo del botón y el de arriba de «Compartir»,
 * que va en la misma fila que «Guardar» (sin sesión, «Guardar» es un enlace).
 */
async function spaceBelow(
  page: import("@playwright/test").Page,
  button: string,
): Promise<number> {
  const below = await page
    .getByRole("link", { name: button })
    .evaluate((n) => n.getBoundingClientRect().bottom);
  const above = await page
    .getByRole("button", { name: "Compartir" })
    .evaluate((n) => n.getBoundingClientRect().top);
  return Math.round(above - below);
}

test("sin stock, el botón dice «Consultar disponibilidad» y va solo", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto(`/productos/${inStock.slug}`);
  const inStockSpace = await spaceBelow(page, "Comprá ya por WhatsApp");

  await page.goto(`/productos/${soldOut.slug}`);
  const button = page.getByRole("link", { name: "Consultar disponibilidad" });
  await expect(button).toBeVisible();
  await expect(page.getByText("Preguntá si va a haber")).toHaveCount(0);
  await expect(page.getByText(/avisamos solos/)).toHaveCount(0);

  const href = new URL((await button.getAttribute("href"))!);
  expect(href.searchParams.get("text")).toContain("quería saber si va a haber");

  const outOfStockSpace = await spaceBelow(page, "Consultar disponibilidad");
  expect(outOfStockSpace).toBe(inStockSpace);

  if (process.env.CAPTURA) {
    await button.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${process.env.CAPTURA}-sin-stock.png` });
    console.log(
      `aire con stock ${inStockSpace}px, sin stock ${outOfStockSpace}px`,
    );
  }
});
