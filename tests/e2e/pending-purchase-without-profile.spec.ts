import { expect, test } from "./support/test";

import { testData, suffix, type TestProduct } from "./support/test-data";
import { signIn } from "./support/session";

/**
 * Quien entra con Google tiene sesión desde la vuelta del proveedor, pero
 * perfil recién en `/completar-perfil`. Si la ficha decidiera solo con la
 * sesión, ofrecería comprar y las acciones lo rechazarían por falta de
 * perfil. Tiene que tratarla como sin sesión, igual que el encabezado, y
 * mandarla a completar el perfil **sin perder la vuelta**.
 *
 * Google no se recorre en local: el estado se arma como lo deja, con sesión
 * abierta y sin fila en `user_profiles`.
 */

test.describe.configure({ mode: "serial" });

const db = testData();
const word = suffix();
let mouse: TestProduct;

test.beforeAll(async () => {
  const brand = `Ratones ${word}`;
  const brandId = await db.createBrand(brand);
  const categoryId = await db.createCategory(`Mouses ${word}`);
  const black = await db.createColor(`Negro ${word}`, "#111111");

  mouse = await db.createProduct({
    name: `Mouse ${word}`,
    brand,
    brandId,
    categoryId,
    price: "15000.00",
    colors: [black],
    stock: 5,
  });
});

test.afterAll(async () => {
  await db.teardown();
});

test("sin perfil, la ficha manda a completarlo y la compra se retoma", async ({
  page,
}) => {
  const account = await db.createAccount(`Sinperfil${word}`);
  await signIn(page, account);

  // El carrito se va en cascada con el perfil.
  await db.sql`DELETE FROM user_profiles WHERE id = ${account.id}`;

  await page.goto(`/productos/${mouse.slug}`);

  await expect(
    page.getByRole("button", { name: "Agregá al carrito" }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "Iniciá sesión para comprar" }).click();

  await page.waitForURL(/\/completar-perfil\?volver=/);
  expect(new URL(page.url()).searchParams.get("volver")).toContain(
    `/productos/${mouse.slug}`,
  );

  await page.getByLabel("Nombre").fill("Sin");
  await page.getByLabel("Apellido").fill("Perfil");
  await page.getByLabel("Teléfono").fill("2920 555555");
  await page.getByRole("button", { name: "Guardar y seguir" }).click();

  await page.waitForURL((url) => url.pathname === `/productos/${mouse.slug}`);
  await expect(page.getByText("Listo, está en tu carrito.")).toBeVisible();
  await expect(page.getByText("Necesitás iniciar sesión")).toHaveCount(0);

  const [row] = await db.sql<{ quantity: number }[]>`
    SELECT ci.quantity
    FROM cart_items ci JOIN carts c ON c.id = ci.cart_id
    WHERE c.user_id = ${account.id}`;
  expect(row?.quantity).toBe(1);
});
