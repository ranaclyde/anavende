import { expect, test } from "./support/test";

import { signIn } from "./support/session";
import { suffix, testData, type Account } from "./support/test-data";

/**
 * Los avisos de los formularios de la tienda (DR §6.6, #266): aparecen al
 * enviar y se van al corregir el campo, sin volver a enviar. La confirmación
 * de contraseña es la excepción: se compara mientras se escribe.
 */

test.describe.configure({ mode: "serial" });

const db = testData();
const word = suffix();
let customer: Account;

test.beforeAll(async () => {
  customer = await db.createAccount("Formularia");
});

test.afterAll(async () => {
  await db.teardown();
});

test("ingreso: el email vacío lo dice al ingresar, y se va al escribir", async ({
  page,
}) => {
  await page.goto("/ingresar");
  const email = page.getByLabel("Email");

  // Recorrer el formulario no marca nada.
  await email.focus();
  await page.keyboard.press("Tab");
  await expect(page.locator("form").getByRole("alert")).toHaveCount(0);

  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await expect(email).toBeFocused();
  await expect(page.getByText("Ese email no parece válido.")).toBeVisible();
  await expect(page.getByText("Escribí tu contraseña.")).toBeVisible();

  await email.fill(customer.email);
  await expect(page.getByText("Ese email no parece válido.")).toHaveCount(0);
  await expect(email).not.toHaveAttribute("aria-invalid", "true");
});

test("ingreso: con la contraseña equivocada, el aviso va arriba y se apaga al editar", async ({
  page,
}) => {
  await page.goto("/ingresar");
  await page.getByLabel("Email").fill(customer.email);
  const password = page.getByLabel("Contraseña", { exact: true });
  await password.fill("no-es-esta-1234");
  await page.getByRole("button", { name: "Ingresar" }).click();

  const notice = page.locator("form").getByRole("alert");
  await expect(notice).toHaveCount(1);
  await expect(page).toHaveURL(/\/ingresar/);

  await password.fill(customer.password);
  await expect(notice).toHaveCount(0);
});

test("alta: el teléfono inválido, y se va al corregirlo", async ({ page }) => {
  await page.goto("/registro");
  await page.getByLabel("Nombre").fill("Prueba");
  await page.getByLabel("Apellido").fill(`Errores ${word}`);
  await page.getByLabel("Email").fill(`e2e-alta-${word}@ejemplo.test`);
  const phone = page.getByLabel("Teléfono");
  await phone.fill("123");
  await page.getByLabel("Contraseña").fill("Prueba-larga-1234");

  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(phone).toHaveAttribute("aria-invalid", "true");
  await expect(phone).toBeFocused();
  await expect(page.getByText(/Le faltan 7 números/)).toBeVisible();
  // La ayuda se esconde mientras está el error.
  await expect(
    page.getByText("Por acá coordinamos la entrega y el pago."),
  ).toHaveCount(0);
  await expect(page).toHaveURL(/\/registro/);

  await phone.fill("2920555555");
  await expect(page.getByText(/Le faltan 7 números/)).toHaveCount(0);
  await expect(
    page.getByText("Por acá coordinamos la entrega y el pago."),
  ).toBeVisible();
});

test("recuperar: un email que no es email", async ({ page }) => {
  await page.goto("/recuperar");
  const email = page.getByLabel("Email");
  await email.fill("no-es-un-email");
  await page.getByRole("button", { name: "Mandame el enlace" }).click();

  await expect(page.getByText("Ese email no parece válido.")).toBeVisible();
  await expect(email).toBeFocused();

  await email.fill(`e2e-nadie-${word}@ejemplo.test`);
  await expect(page.getByText("Ese email no parece válido.")).toHaveCount(0);
});

test("contraseña: la repetida avisa mientras se escribe, antes de guardar", async ({
  page,
}) => {
  await signIn(page, customer);
  await page.goto("/mi-cuenta");
  const nueva = page.getByLabel("Contraseña nueva");
  const repetida = page.getByLabel("Repetila");

  await nueva.fill("Prueba-nueva-1234");
  await repetida.fill("Prueba-nueva-12");
  await expect(
    page.getByText("Las dos contraseñas tienen que ser iguales."),
  ).toBeVisible();
  await expect(repetida).toHaveAttribute("aria-invalid", "true");

  await repetida.fill("Prueba-nueva-1234");
  await expect(
    page.getByText("Las dos contraseñas tienen que ser iguales."),
  ).toHaveCount(0);
});

test("contraseña: la nueva corta, al guardar, y se va al alargarla", async ({
  page,
}) => {
  await signIn(page, customer);
  await page.goto("/mi-cuenta");
  await page.getByLabel("Contraseña actual").fill(customer.password);
  const nueva = page.getByLabel("Contraseña nueva");
  await nueva.fill("corta");
  await page.getByLabel("Repetila").fill("corta");

  // Antes de guardar, nada.
  const short = page.getByText(
    "La contraseña tiene que tener al menos 8 caracteres.",
  );
  await expect(short).toHaveCount(0);

  await page.getByRole("button", { name: "Cambiar contraseña" }).click();
  await expect(short).toBeVisible();
  await expect(nueva).toBeFocused();

  await nueva.fill("cortaaaa");
  await expect(short).toHaveCount(0);
});

test("perfil: el nombre vacío, al guardar, y se va al escribir", async ({
  page,
}) => {
  await signIn(page, customer);
  await page.goto("/mi-cuenta");
  const name = page.getByLabel("Nombre", { exact: true });
  await name.fill("");

  const empty = page.getByText("Escribí tu nombre.");
  await expect(empty).toHaveCount(0);
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(empty).toBeVisible();
  await expect(name).toBeFocused();

  await name.fill("Formularia");
  await expect(empty).toHaveCount(0);
});

test("baja: sin motivo no abre la confirmación", async ({ page }) => {
  await signIn(page, customer);
  await page.goto("/mi-cuenta/baja");
  const reason = page.getByLabel("¿Por qué te querés ir?");

  await page.getByRole("button", { name: "Pedir la baja" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByText("Contanos por qué te querés ir: es obligatorio."),
  ).toBeVisible();
  await expect(reason).toBeFocused();

  // Solo espacios tampoco.
  await reason.fill("   ");
  await expect(
    page.getByText("Contanos por qué te querés ir: es obligatorio."),
  ).toBeVisible();

  await reason.fill("Ya no la uso.");
  await expect(
    page.getByText("Contanos por qué te querés ir: es obligatorio."),
  ).toHaveCount(0);
  await expect(page.getByText(/Es obligatorio, y nos ayuda/)).toBeVisible();
});

test("dirección: la calle vacía, y con «Otra», la provincia", async ({
  page,
}) => {
  await signIn(page, customer);
  await page.goto("/mi-cuenta/direcciones/nueva");
  await page.getByLabel("Nombre de la dirección").fill("Casa");
  await page.getByLabel("Quién la recibe").fill("Formularia Prueba");
  await page.getByLabel("Teléfono").fill("2920555555");
  await page.getByLabel("Altura").fill("123");
  await page.getByLabel("Localidad").selectOption("Otra localidad cercana");
  await page.getByLabel("Nombre de la localidad").fill("San Javier");

  await page.getByRole("button", { name: "Guardar dirección" }).click();
  const street = page.getByLabel("Calle");
  await expect(page.getByText("Escribí la calle.")).toBeVisible();
  await expect(street).toBeFocused();
  await expect(page.getByText("Elegí la provincia.")).toBeVisible();
  await expect(page).toHaveURL(/\/nueva/);

  await street.fill("Mitre");
  await expect(page.getByText("Escribí la calle.")).toHaveCount(0);
  await page.getByLabel("Provincia").selectOption("Río Negro");
  await expect(page.getByText("Elegí la provincia.")).toHaveCount(0);
});

test("checkout: un teléfono inválido, en su campo, y se va al corregirlo", async ({
  page,
}) => {
  const brand = `Checkout ${word}`;
  const product = await db.createProduct({
    name: `Mouse ${word}`,
    brand,
    brandId: await db.createBrand(brand),
    categoryId: await db.createCategory(`Mouses ${word}`),
    price: "15000.00",
    colors: [await db.createColor(`Negro ${word}`, "#111111")],
    stock: 5,
  });
  const [cart] = await db.sql<{ id: string }[]>`
    INSERT INTO carts (user_id) VALUES (${customer.id})
    ON CONFLICT (user_id) DO UPDATE SET user_id = EXCLUDED.user_id
    RETURNING id`;
  await db.sql`
    INSERT INTO cart_items (cart_id, variant_id, quantity, last_seen_price)
    VALUES (${cart!.id}, ${product.variants[0]!.id}, 1, '15000.00')`;

  await signIn(page, customer);
  await page.goto("/checkout");
  await page.getByRole("radio", { name: /Lo retiro/ }).click();
  const phone = page
    .getByRole("region", { name: "Tus datos" })
    .getByLabel("Teléfono", { exact: true });
  await phone.fill("123");

  await page.getByRole("button", { name: "Confirmar pedido" }).click();
  await expect(page.getByText(/Le faltan 7 números/)).toBeVisible();
  await expect(phone).toHaveAttribute("aria-invalid", "true");
  await expect(phone).toBeFocused();
  await expect(page).toHaveURL(/\/checkout/);

  await phone.fill("2920555555");
  await expect(page.getByText(/Le faltan 7 números/)).toHaveCount(0);
});

test("contraseña: corregir la primera apaga el aviso de la repetida", async ({
  page,
}) => {
  await signIn(page, customer);
  await page.goto("/mi-cuenta");
  await page.getByLabel("Contraseña actual").fill(customer.password);
  const nueva = page.getByLabel("Contraseña nueva");
  await nueva.fill("abcdefgh");
  await page.getByLabel("Repetila").fill("abcdefgx");
  await page.getByRole("button", { name: "Cambiar contraseña" }).click();

  const mismatch = page.getByText(
    "Las dos contraseñas tienen que ser iguales.",
  );
  await expect(mismatch).toBeVisible();

  await nueva.fill("abcdefgx");
  await expect(mismatch).toHaveCount(0);
  await expect(page.getByLabel("Repetila")).not.toHaveAttribute(
    "aria-invalid",
    "true",
  );
});

test("dirección: lo escrito en «Otra» no frena si se eligió otra localidad", async ({
  page,
}) => {
  await signIn(page, customer);
  await page.goto("/mi-cuenta/direcciones/nueva");
  await page.getByLabel("Nombre de la dirección").fill(`Otra ${word}`);
  await page.getByLabel("Quién la recibe").fill("Formularia Prueba");
  await page.getByLabel("Teléfono").fill("2920555555");
  await page.getByLabel("Calle").fill("Mitre");
  await page.getByLabel("Altura").fill("123");
  const locality = page.getByLabel("Localidad", { exact: true });
  await locality.selectOption("Otra localidad cercana");
  await page.getByLabel("Nombre de la localidad").fill("x".repeat(61));
  await locality.selectOption("Viedma");

  await page.getByRole("button", { name: "Guardar dirección" }).click();
  await expect(page).toHaveURL(/\/mi-cuenta\/direcciones$/);
});

test("contraseña: la actual equivocada lo dice en su campo, y se va al editarla", async ({
  page,
}) => {
  await signIn(page, customer);
  await page.goto("/mi-cuenta");
  const current = page.getByLabel("Contraseña actual");
  await current.fill("no-es-esta-1234");
  await page.getByLabel("Contraseña nueva").fill("Prueba-nueva-1234");
  await page.getByLabel("Repetila").fill("Prueba-nueva-1234");
  await page.getByRole("button", { name: "Cambiar contraseña" }).click();

  const wrong = page.getByText("Esa no es tu contraseña actual.");
  await expect(wrong).toBeVisible();
  await expect(current).toHaveAttribute("aria-invalid", "true");
  await expect(current).toBeFocused();

  await current.fill(customer.password);
  await expect(wrong).toHaveCount(0);
});
