import { expect, test } from "./support/test";
import sharp from "sharp";

import { axeFindings } from "./support/accessibility";
import {
  testData,
  suffix,
  type Color,
  type Account,
} from "./support/test-data";
import { signIn } from "./support/session";

/**
 * La marca de agua de punta a punta (RF-39). Es una para toda la tienda: se
 * anota cómo estaba y se deja igual.
 */

const db = testData();
const word = suffix();
let admin: Account;
let black: Color;
let product: { id: string };
let before: { enabled: boolean; layers: Record<string, unknown>[] };
const CAPTURE = process.env.CAPTURA;

test.beforeAll(async () => {
  const brand = `Marca ${word}`;
  const brandId = await db.createBrand(brand);
  const categoryId = await db.createCategory(`Categoria ${word}`);
  black = await db.createColor(`Negro ${word}`, "#111111");
  product = await db.createProduct({
    name: `Mouse ${word}`,
    brand,
    brandId,
    categoryId,
    price: "15000.00",
    colors: [black],
    stock: 3,
  });
  admin = await db.createAccount("Ana", "admin");

  const [row] = await db.sql<{ enabled: boolean }[]>`
    SELECT enabled FROM watermark_settings WHERE id = 1`;
  const layers = await db.sql<Record<string, unknown>[]>`
    SELECT image_id, mode, anchor, size_pct, margin_pct, opacity_pct, sort_order
      FROM watermark_layers`;
  before = { enabled: row?.enabled ?? false, layers: [...layers] };
  await db.sql`DELETE FROM watermark_layers`;
  await db.sql`UPDATE watermark_settings SET enabled = false WHERE id = 1`;
});

test.afterAll(async () => {
  // También si falló a mitad: el borrado del final es parte de lo que se
  // prueba y puede no haber llegado.
  const uploads = await db.sql<{ id: string; storage_key: string }[]>`
    DELETE FROM watermark_images WHERE name = ${`logo-${word}`}
    RETURNING id, storage_key`;
  for (const { storage_key } of uploads) {
    await db.deleteFile(`${storage_key}-marca.webp`);
  }
  await db.sql`DELETE FROM watermark_layers`;
  for (const c of before.layers) {
    await db.sql`INSERT INTO watermark_layers ${db.sql(c)}`;
  }
  await db.sql`
    UPDATE watermark_settings SET enabled = ${before.enabled} WHERE id = 1`;
  await db.teardown();
});

function logo(): Promise<Buffer> {
  return sharp({
    create: {
      width: 300,
      height: 300,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      {
        input: {
          create: {
            width: 200,
            height: 200,
            channels: 4,
            background: { r: 200, g: 20, b: 40, alpha: 1 },
          },
        },
        gravity: "center",
      },
    ])
    .png()
    .toBuffer();
}

function photo(): Promise<Buffer> {
  return sharp({
    create: { width: 1600, height: 1200, channels: 3, background: "#d8d4cc" },
  })
    .jpeg()
    .toBuffer();
}

test("se arma, se prueba, se activa y la foto que se sube queda marcada", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "anavende:ayudas:v1",
      JSON.stringify(["panel-producto", "ficha"]),
    ),
  );
  // Axe mide el contraste en el momento, y un aviso a mitad de aparecer
  // tiene el texto a medio color.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page, admin);
  await page.goto("/admin/configuracion/marca-de-agua");

  const activate = page.getByRole("button", {
    name: "Activar la marca de agua",
  });

  // Un JPG no tiene transparencia.
  const library = page.getByRole("region", { name: "Imágenes" });
  const file = library.locator("input[type=file]");
  await file.setInputFiles({
    name: "foto.jpg",
    mimeType: "image/jpeg",
    buffer: await photo(),
  });
  await expect(library.getByRole("alert")).toContainText("PNG");

  const name = `logo-${word}`;
  await file.setInputFiles({
    name: `${name}.png`,
    mimeType: "image/png",
    buffer: await logo(),
  });
  await expect(library.getByText(name, { exact: true })).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText("Desactivada", { exact: true })).toBeVisible();
  await expect(activate).toBeDisabled();

  const layers = page.getByRole("region", { name: "Capas" });
  const addLayer = library.getByRole("button", {
    name: `Agregar una Capa con «${name}»`,
  });
  await addLayer.click();
  await expect(layers.getByRole("radio", { name })).toHaveCount(0);
  await layers.getByRole("radio", { name: "Abajo a la derecha" }).check();
  const opacity = layers.getByRole("slider", { name: "Opacidad" });
  await opacity.focus();
  await page.keyboard.press("End");
  await expect(layers.getByText("100%, como está la imagen")).toBeVisible();

  const preview = page.getByRole("region", { name: "Vista previa" });
  await preview.locator("input[type=file]").setInputFiles({
    name: "prueba.jpg",
    mimeType: "image/jpeg",
    buffer: await photo(),
  });
  const image = preview.getByRole("img", {
    name: "La foto de prueba con la marca de agua puesta",
  });
  await expect(image).toBeVisible({ timeout: 20_000 });

  // Con cambios sin guardar no se activa: activaría otra cosa que la vista.
  await expect(page.getByText("Cambios sin guardar")).toBeVisible();
  await expect(activate).toBeDisabled();

  // Con dos capas se abre una por vez.
  await addLayer.click();
  const first = layers.getByRole("button", { name: /^Capa 1/ });
  await expect(first).toHaveAttribute("aria-expanded", "false");
  await expect(first).toContainText(
    "Abajo a la derecha · tamaño 20% · opacidad 100%",
  );
  await expect(layers.getByRole("button", { name: /^Capa 2/ })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect(layers.getByRole("slider", { name: "Opacidad" })).toHaveCount(1);
  expect(await axeFindings(page)).toEqual([]);

  if (CAPTURE) {
    await expect(preview.getByText("Actualizando")).toBeHidden();
    for (const width of [1280, 1497]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(preview.getByText("Actualizando")).toBeHidden();
      await page.screenshot({
        path: `${CAPTURE}-marca-${width}.png`,
        fullPage: true,
      });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({
      path: `${CAPTURE}-marca-390.png`,
      fullPage: true,
    });
    await page.setViewportSize({ width: 1280, height: 800 });
  }

  await layers.getByRole("button", { name: "Quitar la capa 2" }).click();
  await expect(layers.getByRole("slider", { name: "Opacidad" })).toHaveCount(1);
  await expect(layers.getByRole("button", { name: /^Capa 1/ })).toHaveCount(0);

  await page.getByRole("button", { name: "Guardar capas" }).click();
  await expect(page.getByText("Actualizado")).toBeVisible();

  await activate.click();
  await expect(page.getByText("Activada", { exact: true })).toBeVisible();

  expect(await axeFindings(page)).toEqual([]);

  await page.goto("/admin");
  const onHome = page.getByRole("region", { name: "Tu tienda" });
  await expect(onHome.getByText("Marca de agua activada")).toBeVisible();
  if (CAPTURE) {
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.screenshot({ path: `${CAPTURE}-inicio-${width}.png` });
    }
    await page.setViewportSize({ width: 1280, height: 800 });
  }
  expect(await axeFindings(page)).toEqual([]);
  await onHome.getByRole("link", { name: "Cambiar la marca de agua" }).click();
  await expect(page).toHaveURL(/\/admin\/configuracion\/marca-de-agua$/);

  await page.goto(`/admin/productos/${product.id}`);
  const section = page.getByRole("region", { name: "Colores y stock" });
  await expect(
    section.getByRole("link", { name: "Marca de agua activada" }),
  ).toBeVisible();

  const row = section
    .getByRole("listitem")
    .filter({ hasText: `${black.name} ` })
    .first();
  await row.locator("input[type=file]").setInputFiles({
    name: "producto.jpg",
    mimeType: "image/jpeg",
    buffer: await photo(),
  });
  await expect(
    row.getByRole("button", {
      name: `Opciones de la imagen 1 de ${black.name}`,
    }),
  ).toBeVisible({ timeout: 30_000 });

  const [uploaded] = await db.sql<{ watermarked: boolean }[]>`
    SELECT i.has_watermark AS watermarked
      FROM variant_images i JOIN product_variants v ON v.id = i.variant_id
     WHERE v.product_id = ${product.id}`;
  expect(uploaded.watermarked).toBe(true);

  await page.goto("/admin/configuracion/marca-de-agua");
  await page
    .getByRole("region", { name: "Imágenes" })
    .getByRole("button", { name: `Borrar «${name}»` })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("La usa la capa 1");
  await dialog.getByRole("button", { name: "Borrar" }).click();
  // Con el diálogo abierto lo de atrás no cuenta como visible: se espera a
  // la base.
  await expect
    .poll(async () => {
      const [row] = await db.sql<{ enabled: boolean }[]>`
        SELECT enabled FROM watermark_settings WHERE id = 1`;
      return row.enabled;
    })
    .toBe(false);
  await expect(
    page.getByRole("button", { name: `Borrar «${name}»` }),
  ).toHaveCount(0);
});
