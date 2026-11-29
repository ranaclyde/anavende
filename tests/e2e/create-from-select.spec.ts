import { expect, test, type Locator, type Page } from "./support/test";

import { testData, suffix, type Account } from "./support/test-data";
import { signIn } from "./support/session";

/**
 * Crear una marca, una categoría o un color sin salir del producto: al
 * volver, lo que ya estaba cargado sigue ahí.
 */

const db = testData();
const word = suffix();
const name = `Parlante ${word}`;
const brand = `Sonoros ${word}`;
const category = `Parlantes ${word}`;
const color = `Celeste ${word}`;
let admin: Account;

test.beforeAll(async () => {
  admin = await db.createAccount("Ana", "admin");
});

test.afterAll(async () => {
  // Lo creó la pantalla: hay que buscarlo para borrarlo.
  for (const [list, table, value] of [
    ["brands", "brands", brand],
    ["categories", "categories", category],
    ["colors", "colors", color],
  ] as const) {
    const rows = await db.sql<{ id: string }[]>`
      SELECT id FROM ${db.sql(table)} WHERE name = ${value}`;
    for (const f of rows) db.trackCatalogRow(list, f.id);
  }
  await db.teardown();
});

async function createFrom(
  page: Page,
  selector: Locator,
  typed: string,
  row: string,
) {
  await selector.click();
  await page.keyboard.type(typed);
  await page.getByRole("option", { name: row }).click();
}

test("se crea marca, categoría y color sin salir del producto", async ({
  page,
}) => {
  await signIn(page, admin);
  await page.goto("/admin/productos/nuevo");
  await page.getByRole("textbox", { name: "Nombre" }).fill(name);

  const brandSelect = page.getByRole("combobox", { name: "Marca" });
  await createFrom(page, brandSelect, brand, `Crear la marca «${brand}»`);
  const newBrandDialog = page.getByRole("dialog", { name: "Nueva marca" });
  await expect(
    newBrandDialog.getByRole("textbox", { name: "Nombre" }),
  ).toHaveValue(brand);
  await newBrandDialog.getByRole("button", { name: "Crear" }).click();
  await expect(newBrandDialog).toBeHidden();
  await expect(brandSelect).toContainText(brand);

  const categorySelect = page.getByRole("combobox", { name: "Categoría" });
  await createFrom(
    page,
    categorySelect,
    category,
    `Crear la categoría «${category}»`,
  );
  const newCategoryDialog = page.getByRole("dialog", {
    name: "Nueva categoría",
  });
  await newCategoryDialog.getByRole("button", { name: "Crear" }).click();
  await expect(newCategoryDialog).toBeHidden();
  await expect(categorySelect).toContainText(category);

  await expect(page.getByRole("textbox", { name: "Nombre" })).toHaveValue(name);

  await page.getByRole("textbox", { name: "Precio" }).fill("42000");
  await page.getByRole("button", { name: "Crear producto" }).click();
  await page.waitForURL(/\/admin\/productos\/[0-9a-f-]{36}\?agregar=color$/);
  db.trackProduct(new URL(page.url()).pathname.split("/").pop()!);

  const drawer = page.getByRole("dialog", { name: "Agregar un color" });
  await drawer.getByRole("textbox", { name: "Stock" }).fill("4");
  const colorSelect = drawer.getByRole("combobox", {
    name: "Color",
    exact: true,
  });

  await createFrom(page, colorSelect, color, `Crear el color «${color}»`);
  const step = page.getByRole("dialog", { name: "Nuevo color" });
  await expect(step).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("textbox", { name: "Stock" })).toHaveValue("4");
  await expect(colorSelect).toBeFocused();

  await createFrom(page, colorSelect, color, `Crear el color «${color}»`);
  await expect(step.getByRole("textbox", { name: "Nombre" })).toHaveValue(
    color,
  );
  await step
    .getByRole("textbox", { name: "Color", exact: true })
    .fill("#3399FF");
  await step.getByRole("button", { name: "Crear" }).click();

  await expect(drawer).toBeVisible();
  await expect(colorSelect).toContainText(color);
  await expect(drawer.getByRole("textbox", { name: "Stock" })).toHaveValue("4");
  await drawer.getByRole("button", { name: "Agregar" }).click();
  await expect(drawer).toBeHidden();

  const [row] = await db.sql<
    {
      brand: string;
      category: string;
      color: string;
      hex: string;
      stock: number;
    }[]
  >`
    SELECT b.name AS brand, c.name AS category, co.name AS color,
           lower(co.hex_code) AS hex, v.stock_total AS stock
      FROM products p
      JOIN brands b ON b.id = p.brand_id
      JOIN categories c ON c.id = p.category_id
      JOIN product_variants v ON v.product_id = p.id
      JOIN colors co ON co.id = v.color_id
     WHERE p.name = ${name}`;
  expect(row).toEqual({
    brand,
    category,
    color,
    hex: "#3399ff",
    stock: 4,
  });
});
