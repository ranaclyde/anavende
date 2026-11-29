import { expect, test } from "./support/test";

import { testData, suffix, type Account } from "./support/test-data";
import { signIn } from "./support/session";

/**
 * El producto activo se abre en la tienda y su enlace se copia desde el
 * panel; el inactivo no ofrece ninguno de los dos.
 */

const db = testData();
const word = suffix();
let admin: Account;
let product: { id: string; slug: string };

test.beforeAll(async () => {
  const brand = `Marca ${word}`;
  const brandId = await db.createBrand(brand);
  const categoryId = await db.createCategory(`Categoria ${word}`);
  product = await db.createProduct({
    name: `Teclado ${word}`,
    brand,
    brandId,
    categoryId,
    price: "24500.00",
    colors: [await db.createColor(`Negro ${word}`, "#111111")],
    stock: 5,
  });
  admin = await db.createAccount("Ana", "admin");
});

test.afterAll(async () => {
  await db.teardown();
});

test("copia el enlace del producto activo y lo oculta si está inactivo", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() =>
    localStorage.setItem(
      "anavende:ayudas:v1",
      JSON.stringify(["panel-producto"]),
    ),
  );
  await signIn(page, admin);
  await page.goto(`/admin/productos/${product.id}`);

  const viewLink = page.getByRole("link", { name: "Ver en la tienda" });
  await expect(viewLink).toHaveAttribute("href", `/productos/${product.slug}`);
  const [newTab] = await Promise.all([
    context.waitForEvent("page"),
    viewLink.click(),
  ]);
  await newTab.waitForLoadState();
  await expect(newTab).toHaveURL(new RegExp(`/productos/${product.slug}$`));
  await expect(
    newTab.getByRole("heading", { level: 1, name: `Teclado ${word}` }),
  ).toBeVisible();
  await newTab.close();

  await page.getByRole("button", { name: "Copiar enlace" }).click();
  await expect(page.getByText("Copiaste el enlace")).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied.endsWith(`/productos/${product.slug}`)).toBe(true);
  if (process.env.CAPTURA) {
    await page.waitForTimeout(700);
    await page.screenshot({ path: process.env.CAPTURA });
  }

  await page.getByRole("checkbox", { name: /Activo en la tienda/ }).click();
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page).toHaveURL(/\/admin\/productos$/);

  await page.goto(`/admin/productos/${product.id}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Copiar enlace" }),
  ).toBeHidden();
  await expect(
    page.getByRole("link", { name: "Ver en la tienda" }),
  ).toBeHidden();
});
