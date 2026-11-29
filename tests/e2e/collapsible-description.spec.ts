import { expect, test } from "./support/test";

import { axeFindings } from "./support/accessibility";
import { testData, suffix, type TestProduct } from "./support/test-data";

/**
 * La descripción larga de la ficha se pliega con «Mostrar más»; la corta se
 * muestra entera y sin botón.
 */

const db = testData();
const word = suffix();
let long: TestProduct;
let short: TestProduct;

const PARAGRAPH =
  "Diseño ergonómico con material de alta calidad. Los botones responden con fluidez y el cable trenzado aguanta el uso de todos los días sin enredarse.";

test.beforeAll(async () => {
  const brand = `Marca ${word}`;
  const brandId = await db.createBrand(brand);
  const categoryId = await db.createCategory(`Categoria ${word}`);
  const color = await db.createColor(`Negro ${word}`, "#111111");
  const base = { brand, brandId, categoryId, price: "24500.00", stock: 5 };

  long = await db.createProduct({
    ...base,
    name: `Joystick ${word}`,
    colors: [color],
  });
  short = await db.createProduct({
    ...base,
    name: `Cable ${word}`,
    colors: [color],
  });

  const longText = [
    PARAGRAPH,
    "## Qué trae",
    "- Cable USB-C\n- Manual\n- Funda",
    PARAGRAPH,
    PARAGRAPH,
    `Último renglón ${word}.`,
  ].join("\n\n");
  await db.sql`UPDATE products SET description = ${longText} WHERE id = ${long.id}`;
  await db.sql`UPDATE products SET description = ${"Cable de un metro."} WHERE id = ${short.id}`;
});

test.afterAll(async () => {
  await db.teardown();
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("anavende:ayudas:v1", JSON.stringify(["ficha"])),
  );
});

test("la descripción larga se pliega y se despliega", async ({ page }) => {
  await page.goto(`/productos/${long.slug}`);
  const section = page.getByRole("region", { name: "Sobre el producto" });
  const showMore = section.getByRole("button", { name: "Mostrar más" });

  await expect(showMore).toHaveAttribute("aria-expanded", "false");
  const last = section.getByText(`Último renglón ${word}.`);
  // Recortado, no sacado: está en la página pero fuera de la caja.
  await expect(last).toBeAttached();
  const box = page.locator(`#${await showMore.getAttribute("aria-controls")}`);
  const collapsed = await box.evaluate((n) => n.getBoundingClientRect().height);
  expect(collapsed).toBeLessThanOrEqual(161);

  if (process.env.CAPTURA) {
    await showMore.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${process.env.CAPTURA}-plegada.png` });
  }

  await showMore.click();
  const showLess = section.getByRole("button", { name: "Mostrar menos" });
  await expect(showLess).toHaveAttribute("aria-expanded", "true");
  await expect
    .poll(() => box.evaluate((n) => n.getBoundingClientRect().height))
    .toBeGreaterThan(collapsed + 80);

  if (process.env.CAPTURA) {
    await page.waitForTimeout(400);
    await showLess.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${process.env.CAPTURA}-abierta.png` });
  }

  await showLess.click();
  await expect(showMore).toBeFocused();
  await expect(showMore).toHaveAttribute("aria-expanded", "false");
});

test("plegada, en el teléfono, pasa axe y no ensancha la página", async ({
  page,
}) => {
  // La ficha de `accessibility.spec.ts` tiene una descripción corta y nunca
  // muestra el botón: se revisa acá, a 320px.
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(`/productos/${long.slug}`);
  const section = page.getByRole("region", { name: "Sobre el producto" });
  await expect(
    section.getByRole("button", { name: "Mostrar más" }),
  ).toBeVisible();

  expect(
    await axeFindings(page, "section[aria-labelledby=descripcion]"),
  ).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("la descripción corta se ve entera, sin botón", async ({ page }) => {
  await page.goto(`/productos/${short.slug}`);
  const section = page.getByRole("region", { name: "Sobre el producto" });
  await expect(section.getByText("Cable de un metro.")).toBeVisible();
  // Sin hidratar, el botón todavía no existiría y el test pasaría por el
  // motivo equivocado.
  await page.waitForLoadState("networkidle");
  await expect(section.getByRole("button", { name: /Mostrar/ })).toHaveCount(0);
});
