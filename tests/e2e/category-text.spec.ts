import { expect, test } from "./support/test";

import { testData, suffix, type Account } from "./support/test-data";
import { signIn } from "./support/session";

/**
 * El texto de una categoría sale en su página, debajo del título y en la
 * descripción para Google.
 */

const db = testData();
const word = suffix();
// Empieza con un número para quedar en la primera página del listado, que
// va por nombre.
const name = `0 Rubro ${word}`;
const text = `Con y sin cable, para jugar y para trabajar ${word}.`;
let admin: Account;
let slug: string;

test.beforeAll(async () => {
  const brand = `Marca ${word}`;
  const brandId = await db.createBrand(brand);
  const categoryId = await db.createCategory(name);
  slug = await db.readCategorySlug(categoryId);
  await db.createProduct({
    name: `Auricular ${word}`,
    brand,
    brandId,
    categoryId,
    price: "18900.00",
    colors: [await db.createColor(`Negro ${word}`, "#111111")],
    stock: 3,
  });
  admin = await db.createAccount("Ana", "admin");
});

test.afterAll(async () => {
  await db.teardown();
});

test("el texto se carga en el panel y sale en la página de la categoría", async ({
  page,
}) => {
  await page.goto(`/categorias/${slug}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  await expect(page.getByText("Periféricos y accesorios.")).toBeVisible();

  await signIn(page, admin);
  await page.goto("/admin/catalogo/categorias");
  await page.getByRole("button", { name: `Editar ${name}` }).click();
  await page
    .getByRole("textbox", { name: "Texto de la página (opcional)" })
    .fill(text);
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    page.getByText(`Guardaste la categoría «${name}».`),
  ).toBeVisible();

  await page.getByRole("button", { name: `Editar ${name}` }).click();
  await expect(
    page.getByRole("textbox", { name: "Texto de la página (opcional)" }),
  ).toHaveValue(text);

  await page.goto(`/categorias/${slug}`);
  await expect(page.getByText(text)).toBeVisible();
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    text,
  );
});
