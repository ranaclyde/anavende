import { expect, test } from "./support/test";

import {
  testData,
  suffix,
  type Color,
  type TestProduct,
} from "./support/test-data";

/**
 * Buscar, filtrar, abrir la ficha y pedir por WhatsApp, sin cuenta (TS
 * §17.2, caso 1). Dos productos con la misma palabra para que **el filtro
 * tenga algo que sacar**: con uno solo, un filtro que no hiciera nada también
 * pasaría.
 */

test.describe.configure({ mode: "serial" });

const db = testData();
const word = suffix();
let speaker: TestProduct;
let headphone: TestProduct;
let graphite: Color;
let coral: Color;

test.beforeAll(async () => {
  const brand = `Sonora ${word}`;
  const brandId = await db.createBrand(brand);
  const categoryId = await db.createCategory(`Audio ${word}`);
  graphite = await db.createColor(`Grafito ${word}`, "#3A3A3A");
  coral = await db.createColor(`Coral ${word}`, "#FF7F50");

  speaker = await db.createProduct({
    name: `Parlante ${word}`,
    brand,
    brandId,
    categoryId,
    price: "24500.00",
    colors: [graphite, coral],
    stock: 5,
  });
  headphone = await db.createProduct({
    name: `Auricular ${word}`,
    brand,
    brandId,
    categoryId,
    price: "18000.00",
    colors: [graphite],
    stock: 5,
  });
});

test.afterAll(async () => {
  await db.teardown();
});

test("visitante busca, filtra, abre la ficha y arma el WhatsApp", async ({
  page,
}) => {
  // Mientras se ve el buscador de la portada, el del encabezado no se dibuja.
  await page.goto("/");
  await page
    .getByRole("main")
    .getByRole("searchbox", { name: "Buscar productos" })
    .fill(word);
  await page.keyboard.press("Enter");

  await expect(
    page.getByRole("heading", {
      level: 1,
      name: `Resultados para «${word}»`,
    }),
  ).toBeVisible();
  const results = page.getByRole("region", { name: "Resultados" });
  await expect(page.getByRole("status")).toHaveText("2 productos");
  // El orden es el de «Destacados», que no es lo que se prueba acá.
  await expect(results.getByRole("heading", { level: 3 })).toHaveCount(2);
  expect(
    (await results.getByRole("heading", { level: 3 }).allTextContents())
      .map((t) => t.trim())
      .sort(),
  ).toEqual([headphone.name, speaker.name].sort());

  await page.getByRole("button", { name: /^Filtros/ }).click();
  await page
    .getByRole("link", { name: `${coral.name} — aplicar este filtro` })
    .click();
  await expect(page).toHaveURL(new RegExp(`color=${coral.slug}`));
  // El drawer queda abierto al tocar un filtro, a propósito.
  await page.getByRole("button", { name: "Ver 1 producto" }).click();
  await expect(page.getByRole("status")).toHaveText("1 producto");
  await expect(results.getByRole("heading", { level: 3 })).toHaveText([
    speaker.name,
  ]);

  await results.getByRole("link", { name: speaker.name, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/productos/${speaker.slug}`));
  await expect(
    page.getByRole("heading", { level: 1, name: speaker.name }),
  ).toBeVisible();
  // La tarjeta no lleva el `?color=`: la ficha abre en el primer color.
  await expect(page.getByRole("radio", { name: graphite.name })).toBeChecked();
  // El radio es `sr-only`: lo que se toca es la esfera, que es su `<label>`.
  await page
    .locator("label", {
      has: page.getByRole("radio", { name: coral.name }),
    })
    .click();
  await expect(page.getByRole("radio", { name: coral.name })).toBeChecked();
  await expect(page).toHaveURL(new RegExp(`color=${coral.slug}`));

  await page.getByRole("button", { name: "Agregar uno" }).click();
  await expect(page.getByRole("spinbutton", { name: "Cantidad" })).toHaveValue(
    "2",
  );

  const whatsapp = page.getByRole("link", { name: "Comprá ya por WhatsApp" });
  const link = new URL((await whatsapp.getAttribute("href"))!);

  expect(link.origin + link.pathname).toBe(
    `https://wa.me/${await db.readWhatsappNumber()}`,
  );
  const message = link.searchParams.get("text")!;
  expect(message).toContain(`${speaker.name} (${speaker.brand})`);
  expect(message).toContain(`Color: ${coral.name.toLowerCase()}`);
  expect(message).toContain("Cantidad: 2");
  expect(message).toContain("Precio por unidad: $ 24.500,00");
  expect(message).toContain(`/productos/${speaker.slug}?color=${coral.slug}`);
});
