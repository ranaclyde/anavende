import { expect, test } from "./support/test";

import { axeFindings } from "./support/accessibility";
import {
  testData,
  suffix,
  type Account,
  type TestProduct,
} from "./support/test-data";
import { signIn } from "./support/session";

/**
 * Con más de tres colores, cada uno se pliega y se abre de a uno; con tres o
 * menos se ven enteros.
 */

const db = testData();
const word = suffix();
let admin: Account;
let five: TestProduct;
let three: TestProduct;
let gray: string;

const COLOR_NAMES = ["Negro", "Blanco", "Rojo", "Azul", "Verde"];
const HEX = ["#111111", "#f5f5f5", "#c0392b", "#2c6fbb", "#2e8b57"];

test.beforeAll(async () => {
  const brand = `Marca ${word}`;
  const brandId = await db.createBrand(brand);
  const categoryId = await db.createCategory(`Categoria ${word}`);
  const colors = [];
  for (const [i, name] of COLOR_NAMES.entries()) {
    colors.push(await db.createColor(`${name} ${word}`, HEX[i]));
  }
  const base = { brand, brandId, categoryId, price: "24500.00", stock: 5 };
  five = await db.createProduct({
    ...base,
    name: `Joystick ${word}`,
    colors,
  });
  three = await db.createProduct({
    ...base,
    name: `Mouse ${word}`,
    colors: colors.slice(0, 3),
  });
  // Un sexto color que el producto todavía no tiene, para agregarlo.
  gray = (await db.createColor(`Gris ${word}`, "#888888")).name;
  admin = await db.createAccount("Ana", "admin");
});

test.afterAll(async () => {
  await db.teardown();
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "anavende:ayudas:v1",
      JSON.stringify(["panel-producto"]),
    ),
  );
  await signIn(page, admin);
});

const color = (i: number) => `${COLOR_NAMES[i]} ${word}`;

test("con cinco colores se abre uno por vez, y arranca el primero", async ({
  page,
}) => {
  await page.goto(`/admin/productos/${five.id}`);
  const trigger = (i: number) =>
    page.getByRole("button", { name: new RegExp(`^${color(i)}`) });

  await expect(trigger(0)).toHaveAttribute("aria-expanded", "true");
  for (const i of [1, 2, 3, 4]) {
    await expect(trigger(i)).toHaveAttribute("aria-expanded", "false");
  }
  await expect(
    page.getByRole("button", { name: `Editar ${color(0)}` }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: `Editar ${color(1)}` }),
  ).toHaveCount(0);
  await expect(
    page.locator(`#color-${five.variants[1].id} [data-agregar-fotos]`),
  ).toBeHidden();
  await expect(
    page.locator(`#color-${five.variants[1].id}`).getByText("5 disponibles"),
  ).toBeVisible();

  if (process.env.CAPTURA) {
    await page.locator("#colores-y-stock").scrollIntoViewIfNeeded();
    await page.screenshot({
      path: `${process.env.CAPTURA}-cinco.png`,
      fullPage: true,
    });
  }

  await trigger(2).click();
  await expect(trigger(2)).toHaveAttribute("aria-expanded", "true");
  await expect(trigger(0)).toHaveAttribute("aria-expanded", "false");
  await expect(
    page.getByRole("button", { name: `Sacar ${color(2)}` }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: `Editar ${color(0)}` }),
  ).toHaveCount(0);

  await trigger(2).click();
  await expect(trigger(2)).toHaveAttribute("aria-expanded", "false");

  await trigger(2).focus();
  await page.keyboard.press("ArrowDown");
  await expect(trigger(3)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(trigger(3)).toHaveAttribute("aria-expanded", "true");

  expect(await axeFindings(page, "#colores-y-stock")).toEqual([]);
});

test("con tres colores se ven enteros, sin plegar", async ({ page }) => {
  await page.goto(`/admin/productos/${three.id}`);
  for (const i of [0, 1, 2]) {
    await expect(
      page.getByRole("button", { name: `Editar ${color(i)}` }),
    ).toBeVisible();
  }
  await expect(page.locator("#colores-y-stock [aria-expanded]")).toHaveCount(0);

  if (process.env.CAPTURA) {
    await page.locator("#colores-y-stock").scrollIntoViewIfNeeded();
    await page.screenshot({
      path: `${process.env.CAPTURA}-tres.png`,
      fullPage: true,
    });
  }
});

test("plegados, en el teléfono y en oscuro, pasan axe y no ensanchan la página", async ({
  page,
}) => {
  // La ficha de `accessibility.spec.ts` tiene pocos colores y nunca los
  // pliega: se revisa acá, en el ancho y el tema donde más se rompe.
  await page.addInitScript(() =>
    localStorage.setItem("anavende:admin-theme", "dark"),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/admin/productos/${five.id}`);
  await expect(
    page.getByRole("button", { name: new RegExp(`^${color(1)}`) }),
  ).toHaveAttribute("aria-expanded", "false");

  expect(await axeFindings(page, "#colores-y-stock")).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  if (process.env.CAPTURA) {
    await page
      .getByRole("button", { name: new RegExp(`^${color(1)}`) })
      .scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${process.env.CAPTURA}-telefono.png` });
  }
});

test("agregar un color lo abre y deja el foco en sus fotos", async ({
  page,
}) => {
  await page.goto(`/admin/productos/${five.id}`);
  await page.getByRole("button", { name: "Agregar color" }).click();
  const drawer = page.getByRole("dialog");
  await drawer.getByRole("combobox", { name: "Color" }).click();
  await page.getByRole("option", { name: gray }).click();
  await drawer.getByLabel("Stock").fill("3");
  await drawer.getByRole("button", { name: "Agregar", exact: true }).click();
  await expect(drawer).toBeHidden();

  const next = page.getByRole("button", { name: new RegExp(`^${gray}`) });
  await expect(next).toHaveAttribute("aria-expanded", "true");
  await expect(
    page.getByRole("button", { name: new RegExp(`^${color(0)}`) }),
  ).toHaveAttribute("aria-expanded", "false");
  await expect(
    page.locator("li", { has: next }).locator("[data-agregar-fotos]"),
  ).toBeFocused();
});
