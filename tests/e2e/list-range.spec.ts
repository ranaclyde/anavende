import { expect, test } from "./support/test";

import { axeFindings } from "./support/accessibility";
import { testData, suffix, type Account } from "./support/test-data";
import { signIn } from "./support/session";

/**
 * El contador de los listados del panel dice qué tramo se ve («Del 1 al 40
 * de 45 productos»). Se filtra por una marca propia del test para que el
 * total sea exacto aunque la base tenga otros productos.
 */

const COUNT = 45;

const db = testData();
const word = suffix();
let admin: Account;
let brandId: string;
let onlyOne: string;

test.beforeAll(async () => {
  const brand = `Marca ${word}`;
  brandId = await db.createBrand(brand);
  const categoryId = await db.createCategory(`Categoria ${word}`);
  const colors = [await db.createColor(`Negro ${word}`, "#111111")];
  for (let i = 1; i <= COUNT; i++) {
    await db.createProduct({
      name: `Mouse ${word} ${String(i).padStart(2, "0")}`,
      brand,
      brandId,
      categoryId,
      price: "12000.00",
      colors,
      stock: 3,
    });
  }
  const other = `Otra ${word}`;
  onlyOne = await db.createBrand(other);
  await db.createProduct({
    name: `Teclado ${word}`,
    brand: other,
    brandId: onlyOne,
    categoryId,
    price: "24500.00",
    colors,
    stock: 3,
  });
  admin = await db.createAccount("Ana", "admin");
});

test.afterAll(async () => {
  await db.teardown();
});

test("el contador dice qué tramo se ve, y la paginación lleva a cada página", async ({
  page,
}) => {
  await signIn(page, admin);
  await page.goto(`/admin/productos?marca=${brandId}`);

  const pagination = page.getByRole("navigation", { name: "Paginación" });
  await expect(
    page.getByText(`Del 1 al 40 de ${COUNT} productos`, { exact: true }),
  ).toBeVisible();
  await expect(pagination).not.toContainText("Del ");
  await expect(
    pagination.getByRole("link", { name: "Página 1" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    pagination.getByRole("link", { name: "Página 2" }),
  ).toBeVisible();
  await expect(pagination.getByRole("link", { name: /Anterior/ })).toHaveCount(
    0,
  );
  if (process.env.CAPTURA) {
    await pagination.scrollIntoViewIfNeeded();
    await page.screenshot({ path: process.env.CAPTURA });
  }

  await pagination.getByRole("link", { name: /Siguiente/ }).click();
  await expect(page).toHaveURL(/pagina=2/);
  await expect(
    page.getByText(`Del 41 al ${COUNT} de ${COUNT} productos`, {
      exact: true,
    }),
  ).toBeVisible();
  await expect(pagination.getByRole("link", { name: /Siguiente/ })).toHaveCount(
    0,
  );
  await expect(
    pagination.getByRole("link", { name: /Anterior/ }),
  ).toBeVisible();
  // En `accessibility.spec.ts` la paginación aparece o no según cuántas filas
  // tenga la base ese día.
  expect(await axeFindings(page, 'nav[aria-label="Paginación"]')).toEqual([]);

  await page.goto(`/admin/productos?marca=${onlyOne}`);
  await expect(
    page.getByRole("link", { name: `Teclado ${word}`, exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Paginación" }),
  ).toHaveCount(0);
});

test("a 320px, las tarjetas y la paginación no ensanchan la página", async ({
  page,
}) => {
  // `accessibility.spec.ts` mide los 320px solo en la tienda.
  await page.setViewportSize({ width: 390, height: 800 });
  await signIn(page, admin);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(`/admin/productos?marca=${brandId}`);
  const card = page.locator("li.rounded-panel-card").first();
  await expect(card).toBeVisible();

  const measure = await card.evaluate((li) => {
    const box = li.getBoundingClientRect();
    return {
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      outside: [...li.querySelectorAll("*")].filter(
        (e) => e.getBoundingClientRect().right > box.right + 0.5,
      ).length,
    };
  });
  expect(measure).toEqual({ overflow: 0, outside: 0 });
  await expect(card.getByRole("button", { name: /^Borrar/ })).toBeInViewport();
});
