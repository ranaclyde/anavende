import { execFileSync } from "node:child_process";

import sharp from "sharp";

import { expect, test } from "./support/test";

import { axeFindings } from "./support/accessibility";
import { testData, suffix, type Account } from "./support/test-data";
import { signIn } from "./support/session";
import { slugify } from "@/lib/slug";

/**
 * «Descargar fotos»: un zip con las fotos del producto, en JPG y con una
 * carpeta por color. Se abre con el `zipfile` de Python.
 */

const db = testData();
const word = suffix();
let admin: Account;
let product: { id: string; slug: string };
const color = `Azul ${word}`;

test.beforeAll(async () => {
  const brand = `Marca ${word}`;
  const brandId = await db.createBrand(brand);
  const categoryId = await db.createCategory(`Categoria ${word}`);
  const blue = await db.createColor(color, "#2244CC");
  product = await db.createProduct({
    name: `Joystick ${word}`,
    brand,
    brandId,
    categoryId,
    price: "25000.00",
    colors: [blue],
    stock: 3,
  });
  admin = await db.createAccount("Ana", "admin");
});

test.afterAll(async () => {
  await db.teardown();
});

function zipfile(route: string, code: string): string {
  return execFileSync(
    "python3",
    [
      "-I",
      "-c",
      `import sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); ${code}`,
      route,
    ],
    { encoding: "utf8" },
  ).trim();
}

test("baja un zip con las fotos del producto en JPG", async ({ page }) => {
  await signIn(page, admin);
  await page.goto(`/admin/productos/${product.id}`);
  const section = page.getByRole("region", { name: "Colores y stock" });
  await expect(
    section.getByRole("button", { name: "Agregar color" }),
  ).toBeVisible();
  // Sin fotos no hay botón: un zip vacío no sirve.
  await expect(
    section.getByRole("button", { name: "Descargar fotos" }),
  ).toHaveCount(0);

  const row = section
    .getByRole("listitem")
    .filter({ hasText: `${color} ` })
    .first();
  await row.locator("input[type=file]").setInputFiles({
    name: "foto.png",
    mimeType: "image/png",
    buffer: await sharp({
      create: { width: 900, height: 600, channels: 3, background: "#2244CC" },
    })
      .png()
      .toBuffer(),
  });
  const downloadButton = section.getByRole("button", {
    name: "Descargar fotos",
  });
  await expect(downloadButton).toBeVisible();
  expect(await axeFindings(page)).toEqual([]);

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    downloadButton.click(),
  ]);
  expect(download.suggestedFilename()).toBe(`${product.slug}-fotos.zip`);
  const route = await download.path();

  expect(
    JSON.parse(zipfile(route, "print(__import__('json').dumps(z.namelist()))")),
  ).toEqual([`${slugify(color)}/1.jpg`]);
  // Del tamaño de la `-detail`: la de 900 no se agranda.
  const photo = await sharp(
    execFileSync("python3", [
      "-I",
      "-c",
      "import sys,zipfile; sys.stdout.buffer.write(zipfile.ZipFile(sys.argv[1]).read(sys.argv[2]))",
      route,
      `${slugify(color)}/1.jpg`,
    ]),
  ).metadata();
  expect(photo).toMatchObject({ format: "jpeg", width: 900, height: 600 });
});
