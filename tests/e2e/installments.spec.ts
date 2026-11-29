import { expect, test } from "./support/test";

import { axeFindings } from "./support/accessibility";
import { testData, suffix, type Account } from "./support/test-data";
import { signIn } from "./support/session";
import { PAGE_SIZE } from "@/modules/catalog/pagination";

/** Promociones de cuotas por medio de pago (RF-40). */

const db = testData();
const word = suffix();
const goCuotas = `Go Cuotas ${word}`;
const naranja = `Naranja ${word}`;
let admin: Account;
let product: { id: string; slug: string };
let cheap: { id: string; slug: string };

test.beforeAll(async () => {
  const brand = `Marca ${word}`;
  const brandId = await db.createBrand(brand);
  const categoryId = await db.createCategory(`Categoria ${word}`);
  const black = await db.createColor(`Negro ${word}`, "#111111");
  product = await db.createProduct({
    name: `Teclado ${word}`,
    brand,
    brandId,
    categoryId,
    price: "37000.00",
    colors: [black],
    stock: 5,
  });
  cheap = await db.createProduct({
    name: `Pad ${word}`,
    brand,
    brandId,
    categoryId,
    price: "5000.00",
    colors: [black],
    stock: 5,
  });
  await db.createPaymentMethod(goCuotas);
  const naranjaId = await db.createPaymentMethod(naranja);
  // La segunda, por la base: de ella se prueba solo cómo se muestra.
  await db.sql`
    INSERT INTO payment_promotions
           (payment_method_id, plan_name, installments, surcharge_pct,
            starts_on)
    VALUES (${naranjaId}, 'Plan Z', 3, 15,
            (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date)`;
  admin = await db.createAccount("Ana", "admin");
});

test.afterAll(async () => {
  await db.teardown();
});

/**
 * El medio se creó al final de la lista: está en la última página, que
 * depende de cuántos haya en la base local.
 */
async function openPromotions(page: import("@playwright/test").Page) {
  const [{ n }] = await db.sql<{ n: number }[]>`
    SELECT count(*)::int AS n FROM payment_methods`;
  const last = Math.max(1, Math.ceil(n / PAGE_SIZE));
  await page.goto(`/admin/catalogo/medios-de-pago?pagina=${last}`);
  await page
    .getByRole("button", { name: `Promociones de cuotas de ${goCuotas}` })
    .first()
    .click();
}

test("se carga en el panel y la ficha la muestra debajo del precio", async ({
  page,
}) => {
  await signIn(page, admin);
  await openPromotions(page);

  const drawer = page.getByRole("dialog", { name: `Cuotas con ${goCuotas}` });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByText("Todavía no cargaste ninguna")).toBeVisible();
  expect(await axeFindings(page, '[role="dialog"]')).toEqual([]);

  await drawer.getByRole("button", { name: "Nueva promoción" }).click();
  const form = page.getByRole("dialog", { name: "Nueva promoción" });
  await form.getByLabel("Cuotas", { exact: true }).fill("6");
  await form.getByLabel("Monto mínimo").fill("20.000");
  // La vista previa calcula sobre el mínimo: 20000 / 6 = 3333,333… → ,34.
  await expect(form.getByText("En un producto de $ 20.000,00")).toBeVisible();
  await expect(form.getByText(/6 cuotas de \$\s3\.333,34/)).toBeVisible();
  expect(await axeFindings(page, '[role="dialog"]')).toEqual([]);

  await form.getByLabel("Hasta").fill("2020-01-01");
  await form.getByRole("button", { name: "Crear" }).click();
  await expect(
    form.getByText("La fecha de fin no puede ser anterior a la de inicio."),
  ).toBeVisible();
  await form.getByLabel("Hasta").fill("");
  await form.getByRole("button", { name: "Crear" }).click();

  const list = page.getByRole("dialog", { name: `Cuotas con ${goCuotas}` });
  await expect(
    list.getByText("6 cuotas sin interés", { exact: true }),
  ).toBeVisible();
  await expect(list.getByText("Vigente", { exact: true })).toBeVisible();
  await list.getByRole("button", { name: "Cerrar" }).first().click();
  await expect(page.getByText("1 promoción vigente").first()).toBeVisible();

  // La de 6 sin interés gana a la de 3 con recargo.
  await page.goto(`/productos/${product.slug}`);
  await expect(
    page.getByText(/^Mismo precio en 6 cuotas de \$\s6\.166,67 con Go Cuotas/),
  ).toBeVisible();
  const naranjaOnProductDetail =
    /^3 cuotas de \$\s14\.183,34 con Plan Z de Naranja/;
  await expect(page.getByText(naranjaOnProductDetail)).toHaveCount(0);

  await page.getByRole("button", { name: "Ver otras opciones" }).click();
  const modal = page.getByRole("dialog", { name: "Cuotas para este producto" });
  await expect(modal).toBeVisible();
  // Solo las de esta prueba: la base local puede tener otras cargadas a mano.
  await expect(
    modal.getByRole("listitem").filter({ hasText: word }),
  ).toHaveText([
    /6 cuotas de \$\s6\.166,67\s*con Go Cuotas/,
    /3 cuotas de \$\s14\.183,34\s*con Plan Z de Naranja/,
  ]);
  await expect(
    modal.getByRole("heading", { name: "Mismo precio" }),
  ).toBeVisible();
  await expect(
    modal.getByRole("heading", { name: "Con recargo" }),
  ).toBeVisible();
  // A mitad del fundido de entrada, axe mide colores que nadie llega a leer.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
  expect(await axeFindings(page, '[role="dialog"]')).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();
  expect(await axeFindings(page)).toEqual([]);

  // El de $ 5.000 no llega al mínimo de Go Cuotas. Solo si la base local no
  // tiene otras promociones vigentes: también le aplicarían a este producto.
  const [{ others }] = await db.sql<{ others: number }[]>`
    SELECT count(*)::int AS others
      FROM payment_promotions pp
      JOIN payment_methods pm ON pm.id = pp.payment_method_id
     WHERE pp.is_active AND pm.is_active
       AND pm.name NOT IN (${goCuotas}, ${naranja})`;
  if (others === 0) {
    await page.goto(`/productos/${cheap.slug}`);
    await expect(
      page.getByText(/^3 cuotas de \$\s1\.916,67 con Plan Z de Naranja/),
    ).toBeVisible();
    await expect(page.getByText(/Go Cuotas/)).toHaveCount(0);
    await expect(page.getByText("Ver otras opciones")).toHaveCount(0);
  } else {
    test.info().annotations.push({
      type: "salteado",
      description: `«Sin enlace con una sola»: hay ${others} promociones ajenas en la base local`,
    });
  }

  await openPromotions(page);
  await page
    .getByRole("button", { name: "Desactivar 6 cuotas sin interés" })
    .click();
  await expect(page.getByText("Desactivada", { exact: true })).toBeVisible();
  await page.goto(`/productos/${product.slug}`);
  await expect(page.getByText(/Go Cuotas/)).toHaveCount(0);
  // Si no hay una ajena que le gane.
  if (others === 0) {
    await expect(page.getByText(naranjaOnProductDetail)).toBeVisible();
  }
});

test("el drawer pasa axe en el modo oscuro del panel", async ({ browser }) => {
  const context = await browser.newContext();
  await context.addInitScript(() => {
    localStorage.setItem("anavende:admin-theme", "dark");
  });
  const page = await context.newPage();
  await signIn(page, admin);
  await openPromotions(page);
  await expect(
    page.getByRole("dialog", { name: `Cuotas con ${goCuotas}` }),
  ).toBeVisible();
  await page.waitForTimeout(500);
  expect(await axeFindings(page, '[role="dialog"]')).toEqual([]);
  await page.getByRole("button", { name: "Nueva promoción" }).click();
  await page.waitForTimeout(500);
  expect(await axeFindings(page, '[role="dialog"]')).toEqual([]);
  await context.close();
});
