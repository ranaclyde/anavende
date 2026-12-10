import { expect, test, type Locator } from "./support/test";

import {
  suffix,
  testData,
  type Account,
  type Order,
  type TestProduct,
} from "./support/test-data";
import { signIn } from "./support/session";
import { PAGE_SIZE } from "@/modules/catalog/pagination";

/**
 * Los avisos de los formularios del panel (DR §6.6, #254): aparecen al
 * guardar y se van al corregir el campo, sin volver a guardar.
 */

test.describe.configure({ mode: "serial" });

const db = testData();
const word = suffix();
let admin: Account;
let customer: Account;
let order: Order;
let product: TestProduct;
const paymentMethod = `Pago ${word}`;

test.beforeAll(async () => {
  admin = await db.createAccount("Ana", "admin");
  customer = await db.createAccount("Compradora");

  const brand = `Errores ${word}`;
  product = await db.createProduct({
    name: `Teclado ${word}`,
    brand,
    brandId: await db.createBrand(brand),
    categoryId: await db.createCategory(`Teclados ${word}`),
    price: "50000.00",
    colors: [await db.createColor(`Negro ${word}`, "#111111")],
    stock: 3,
  });
  await db.createPaymentMethod(paymentMethod);
  order = await db.createOrder(customer, [
    {
      product,
      variant: product.variants[0],
      quantity: 1,
      price: "50000.00",
    },
  ]);
});

test.afterAll(async () => {
  // `teardown` no borra devoluciones, y la orden no se borra con una encima.
  await db.sql`
    DELETE FROM stock_movements WHERE return_id IN (
      SELECT id FROM returns WHERE order_id = ${order.id})`;
  await db.sql`DELETE FROM returns WHERE order_id = ${order.id}`;
  // La crea la pantalla, no `testData`.
  await db.sql`DELETE FROM brands WHERE name = ${`Nueva ${word}`}`;
  await db.teardown();
});

test.beforeEach(async ({ page }) => {
  await signIn(page, admin);
});

/**
 * Guarda con `bad`, ve el aviso del campo y lo corrige con `good`: el aviso
 * se va sin volver a guardar.
 */
async function expectErrorClears({
  field,
  bad,
  good,
  message,
  save,
}: {
  field: Locator;
  bad: string;
  good: string;
  message: string | RegExp;
  save: Locator;
}) {
  await field.fill(bad);
  await save.click();

  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(field).toBeFocused();
  // El error va primero: el umbral suma después el id de «unidades».
  const [errorId] = (await field.getAttribute("aria-describedby"))!.split(" ");
  const error = field.page().locator(`[id="${errorId}"]`);
  await expect(error).toHaveRole("alert");
  await expect(error).toContainText(message);

  await field.fill(good);
  await expect(field).not.toHaveAttribute("aria-invalid", "true");
  await expect(error).toBeHidden();
}

test("bloquear una cuenta: el motivo", async ({ page }) => {
  await page.goto(`/admin/usuarios/${customer.id}`);
  await page.getByRole("button", { name: "Bloquear la cuenta" }).click();
  const dialog = page.getByRole("dialog");

  await expectErrorClears({
    field: dialog.getByLabel("¿Por qué la bloqueás?"),
    bad: "   ",
    good: "Pedidos sin retirar.",
    message: "Escribí el motivo",
    save: dialog.getByRole("button", { name: "Sí, bloquear" }),
  });
  await dialog.getByRole("button", { name: "Dejarlo como está" }).click();
});

test("registrar y anular una devolución: el motivo", async ({ page }) => {
  await page.goto(`/admin/ordenes/${order.orderNumber}`);
  await page.getByRole("button", { name: "Finalizar", exact: true }).click();
  const finish = page.getByRole("dialog");
  await finish.getByRole("button", { name: "Finalizar la orden" }).click();
  await expect(finish).toBeHidden();

  await page.getByRole("button", { name: "Registrar devolución" }).click();
  const record = page.getByRole("dialog");
  await expectErrorClears({
    field: record.getByLabel("Motivo de la devolución"),
    bad: " ",
    good: "No le gustó.",
    message: "Contá por qué se devuelve.",
    save: record.getByRole("button", { name: "Registrar la devolución" }),
  });
  await record.getByRole("button", { name: "Registrar la devolución" }).click();
  await expect(record).toBeHidden();

  await page.goto("/admin/devoluciones");
  await page.getByRole("button", { name: "Anular" }).first().click();
  const cancel = page.getByRole("dialog");
  await expectErrorClears({
    field: cancel.getByLabel("Motivo de la anulación"),
    bad: "",
    good: "Me equivoqué de renglón.",
    message: "Contá por qué se devuelve.",
    save: cancel.getByRole("button", { name: "Anular la devolución" }),
  });
  await cancel.getByRole("button", { name: "No, dejarla" }).click();
});

test("alta de una cuenta: el email", async ({ page }) => {
  await page.goto("/admin/usuarios/nuevo");
  await page.getByLabel("Nombre").fill("Lucía");
  await page.getByLabel("Apellido").fill("Prueba");
  await page.getByLabel("Teléfono").fill("1155555555");

  await expectErrorClears({
    field: page.getByLabel("Email"),
    bad: "lucia",
    good: `lucia-${word}@ejemplo.test`,
    message: "Ese email no parece válido.",
    save: page.getByRole("button", { name: "Crear cuenta y mandar el email" }),
  });
});

test("datos de una cuenta: el teléfono, y lo guardado vuelve sin el +549", async ({
  page,
}) => {
  await page.goto(`/admin/usuarios/${customer.id}`);
  const phone = page.getByLabel("Teléfono");
  const save = page.getByRole("button", { name: "Guardar datos" });

  await expectErrorClears({
    field: phone,
    bad: "12",
    good: "1123456789",
    message: "Le faltan 8 números",
    save,
  });

  await save.click();
  await expect(page.getByText("Datos guardados.")).toBeVisible();
  await expect(phone).toHaveValue("1123456789");
  await expect(save).toBeDisabled();
});

test("medio de pago: el nombre", async ({ page }) => {
  await page.goto("/admin/catalogo/medios-de-pago");
  await page.getByRole("button", { name: "Nuevo medio de pago" }).click();
  const sheet = page.getByRole("dialog", { name: "Nuevo medio de pago" });

  await expectErrorClears({
    field: sheet.getByLabel("Nombre"),
    bad: "a",
    good: "Efectivo",
    message: "El nombre necesita al menos 2 caracteres.",
    save: sheet.getByRole("button", { name: "Crear" }),
  });
});

test("promoción: la fecha de fin", async ({ page }) => {
  const [{ n }] = await db.sql<{ n: number }[]>`
    SELECT count(*)::int AS n FROM payment_methods`;
  await page.goto(
    `/admin/catalogo/medios-de-pago?pagina=${Math.max(1, Math.ceil(n / PAGE_SIZE))}`,
  );
  await page
    .getByRole("button", { name: `Promociones de cuotas de ${paymentMethod}` })
    .first()
    .click();
  await page.getByRole("button", { name: "Nueva promoción" }).click();
  const sheet = page.getByRole("dialog", { name: "Nueva promoción" });

  await expectErrorClears({
    field: sheet.getByLabel("Hasta"),
    bad: "2020-01-01",
    good: "2099-12-31",
    message: "La fecha de fin no puede ser anterior a la de inicio.",
    save: sheet.getByRole("button", { name: "Crear" }),
  });
});

test("configuración: el umbral de stock bajo", async ({ page }) => {
  await page.goto("/admin/configuracion");

  await expectErrorClears({
    field: page.getByLabel("Avisar «stock bajo» a partir de"),
    bad: "3,5",
    good: "5",
    message: "Escribí un número entero",
    save: page.getByRole("button", { name: "Guardar cambios" }),
  });
});

test("configuración: guardar deja «Actualizado» y el botón apagado", async ({
  page,
}) => {
  await page.goto("/admin/configuracion");
  const threshold = page.getByLabel("Avisar «stock bajo» a partir de");
  const save = page.getByRole("button", { name: "Guardar cambios" });
  const original = await threshold.inputValue();
  const other = original === "7" ? "8" : "7";

  // Si nunca se guardó, el botón ya está prendido; si no, tocar lo prende.
  await threshold.fill(other);
  await expect(page.getByText("Cambios sin guardar")).toBeVisible();
  await save.click();
  await expect(page.getByText("Actualizado")).toBeVisible();
  await expect(save).toBeDisabled();
  await expect(threshold).toHaveValue(other);

  await threshold.fill(original);
  await save.click();
  await expect(save).toBeDisabled();
});

test("legales: el texto no puede quedar vacío", async ({ page }) => {
  await page.goto("/admin/legales/garantias");
  const text = page.getByLabel("Texto de «Garantías y devoluciones»");
  const save = page.getByRole("button", { name: "Guardar cambios" });

  await text.fill("");
  await save.click();
  await expect(text).toHaveAttribute("aria-invalid", "true");
  await expect(text).toBeFocused();
  await expect(
    page.getByText("La página no puede quedar vacía."),
  ).toBeVisible();
  // El borde rojo se ve aunque el editor tenga el foco. Con `poll`: el
  // borde cambia con una transición.
  const errorColor = await page
    .getByText("La página no puede quedar vacía.")
    .evaluate((el) => getComputedStyle(el).color);
  await expect
    .poll(() =>
      text.evaluate(
        (el) =>
          getComputedStyle(el.closest(".rounded-panel-control")!)
            .borderTopColor,
      ),
    )
    .toBe(errorColor);

  await text.pressSequentially("Hay garantía.");
  await expect(text).not.toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("La página no puede quedar vacía.")).toBeHidden();
});

test("legales: guardar deja «Actualizado» y el botón apagado", async ({
  page,
}) => {
  const before = await db.sql<{ content: string; updated_at: Date }[]>`
    SELECT content, updated_at FROM legal_pages WHERE slug = 'garantias'`;

  try {
    await page.goto("/admin/legales/garantias");
    const text = page.getByLabel("Texto de «Garantías y devoluciones»");
    const save = page.getByRole("button", { name: "Guardar cambios" });

    await expect(save).toBeDisabled();
    await text.fill(`Garantía de prueba ${word}.`);
    await expect(page.getByText("Cambios sin guardar")).toBeVisible();
    await save.click();
    await expect(page.getByText("Actualizado")).toBeVisible();
    await expect(save).toBeDisabled();

    const [after] = await db.sql<{ content: string }[]>`
      SELECT content FROM legal_pages WHERE slug = 'garantias'`;
    expect(after.content).toBe(`Garantía de prueba ${word}.`);
  } finally {
    if (before.length) {
      await db.sql`
        UPDATE legal_pages
           SET content = ${before[0].content}, updated_at = ${before[0].updated_at}
         WHERE slug = 'garantias'`;
    } else {
      await db.sql`DELETE FROM legal_pages WHERE slug = 'garantias'`;
    }
  }
});

test("marca: un nombre repetido lo dice el servidor, y se va al editarlo", async ({
  page,
}) => {
  await page.goto("/admin/catalogo/marcas");
  await page.getByRole("button", { name: "Nueva marca" }).click();
  const sheet = page.getByRole("dialog", { name: "Nueva marca" });

  await expectErrorClears({
    field: sheet.getByLabel("Nombre"),
    bad: `Errores ${word}`,
    good: `Errores ${word} bis`,
    message: "Ese nombre ya está usado.",
    save: sheet.getByRole("button", { name: "Crear" }),
  });
});

test("color: el código", async ({ page }) => {
  await page.goto("/admin/catalogo/colores");
  await page.getByRole("button", { name: "Nuevo color" }).click();
  const sheet = page.getByRole("dialog", { name: "Nuevo color" });
  await sheet.getByLabel("Nombre").fill(`Turquesa ${word}`);

  await expectErrorClears({
    field: sheet.getByLabel("Color", { exact: true }),
    bad: "#12",
    good: "#1abc9c",
    message: "Poné un color en formato #a1b2c3.",
    save: sheet.getByRole("button", { name: "Crear" }),
  });
});

test("variante: el stock", async ({ page }) => {
  await page.goto(`/admin/productos/${product.id}`);
  await page.getByRole("button", { name: `Editar Negro ${word}` }).click();
  const sheet = page.getByRole("dialog", { name: `Editar «Negro ${word}»` });

  await expectErrorClears({
    field: sheet.getByLabel("Stock"),
    bad: "1,5",
    good: "2",
    message: "Poné cuántas unidades hay, en números enteros.",
    save: sheet.getByRole("button", { name: "Guardar" }),
  });
});

test("producto: el precio, y un monto con coma y punto de miles", async ({
  page,
}) => {
  await page.goto(`/admin/productos/${product.id}`);

  await expectErrorClears({
    field: page.getByRole("textbox", { name: "Precio" }),
    bad: "",
    good: "1.234,50",
    message: "Poné un precio",
    save: page.getByRole("button", { name: "Guardar cambios" }),
  });
});

test("producto: lo cargado vuelve después de recargar la página", async ({
  page,
}) => {
  await page.goto("/admin/productos/nuevo");
  const productName = page.getByRole("textbox", { name: "Nombre" });
  await productName.fill(`Mouse ${word}`);
  await page.getByRole("textbox", { name: "Precio" }).fill("15000");

  // El aviso de salir sin guardar pregunta antes de recargar.
  page.once("dialog", (dialog) => dialog.accept());
  await page.reload();

  await expect(
    page.getByText("Recuperamos lo que estabas cargando"),
  ).toBeVisible();
  await expect(productName).toHaveValue(`Mouse ${word}`);
  await expect(page.getByRole("textbox", { name: "Precio" })).toHaveValue(
    "15000",
  );
});

/** Agrega el teclado desde el buscador, que queda abierto, y lo cierra. */
async function addKeyboard(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: "Agregar productos" }).click();
  const picker = page.getByRole("dialog");
  await picker.getByRole("textbox", { name: "Buscar un producto" }).fill(word);
  await picker
    .getByRole("button", { name: new RegExp(`Teclado ${word}`) })
    .click();
  await page.keyboard.press("Escape");
  await expect(picker).toBeHidden();
}

test("orden a mano: el nombre del comprador", async ({ page }) => {
  await page.goto("/admin/ordenes/nueva");

  await expectErrorClears({
    field: page.getByRole("textbox", { name: "A nombre de" }),
    bad: "",
    good: "Marta",
    message: "Escribí el nombre del comprador.",
    save: page.getByRole("button", { name: "Cargar la orden" }),
  });
});

test("orden a mano: sin productos, el aviso lleva a agregarlos", async ({
  page,
}) => {
  await page.goto("/admin/ordenes/nueva");
  await page.getByRole("textbox", { name: "A nombre de" }).fill("Marta");
  await page.getByRole("textbox", { name: "Teléfono" }).fill("2920 55 5555");
  await page.getByRole("button", { name: "Cargar la orden" }).click();

  await expect(page.getByText("Agregá al menos un producto.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Agregar productos" }),
  ).toBeFocused();

  await addKeyboard(page);
  await expect(page.getByText("Agregá al menos un producto.")).toBeHidden();
});

test("orden a mano: un renglón con cantidad cero, y se carga", async ({
  page,
}) => {
  await page.goto("/admin/ordenes/nueva");
  await page.getByRole("textbox", { name: "A nombre de" }).fill("Marta");
  await page.getByRole("textbox", { name: "Teléfono" }).fill("2920 55 5555");
  await addKeyboard(page);

  await expectErrorClears({
    field: page.getByRole("spinbutton", { name: "Cantidad" }),
    bad: "0",
    good: "2",
    message: "La cantidad tiene que ser al menos 1.",
    save: page.getByRole("button", { name: "Cargar la orden" }),
  });

  await page.getByRole("button", { name: "Cargar la orden" }).click();
  await page.waitForURL(/\/admin\/ordenes\/\d+$/);
  await expect(page.getByText(`Teclado ${word}`).first()).toBeVisible();
});

test("datos de cuenta: sin teléfono, se guarda igual", async ({ page }) => {
  await db.sql`UPDATE user_profiles SET phone = NULL WHERE id = ${customer.id}`;
  await page.goto(`/admin/usuarios/${customer.id}`);

  await page.getByRole("textbox", { name: "Nombre" }).fill("Compradora Dos");
  await page.getByRole("button", { name: "Guardar datos" }).click();

  await expect(page.getByText("Datos guardados")).toBeVisible();
});

test("producto: crear la marca desde el selector apaga su aviso", async ({
  page,
}) => {
  await page.goto("/admin/productos/nuevo");
  await page.getByRole("textbox", { name: "Nombre" }).fill(`Mouse ${word}`);
  await page.getByRole("button", { name: "Crear producto" }).click();
  const brandSelect = page.getByRole("combobox", { name: "Marca" });
  await expect(brandSelect).toHaveAttribute("aria-invalid", "true");

  await brandSelect.click();
  await page.keyboard.type(`Nueva ${word}`);
  await page
    .getByRole("option", { name: `Crear la marca «Nueva ${word}»` })
    .click();
  const dialog = page.getByRole("dialog", { name: "Nueva marca" });
  await dialog.getByRole("button", { name: "Crear" }).click();
  await expect(dialog).toBeHidden();

  await expect(brandSelect).toContainText(`Nueva ${word}`);
  await expect(brandSelect).not.toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("Elegí una marca.")).toHaveCount(0);
});

test("producto: el aviso del descuento sale una sola vez", async ({ page }) => {
  await page.goto(`/admin/productos/${product.id}`);
  await page.getByRole("textbox", { name: "Descuento" }).fill("90000");
  await page.getByRole("button", { name: "Guardar cambios" }).click();

  await expect(
    page.getByText("El descuento tiene que ser menor que el precio."),
  ).toHaveCount(1);
  await expect(
    page.getByText("Corregí el descuento para ver cómo queda."),
  ).toBeVisible();

  await page.getByRole("textbox", { name: "Descuento" }).fill("5000");
  await expect(page.getByText("Se muestra")).toBeVisible();
});
