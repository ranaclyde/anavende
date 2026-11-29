import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { db } from "@/db";
import { buildZip } from "@/lib/zip";
import {
  readProductPhotos,
  zipEntryNames,
  photosZip,
} from "@/modules/media/download";
import {
  deleteVariantImage,
  publishVariantImage,
} from "@/modules/media/upload";
import {
  cleanCatalog,
  createVariant,
  createProduct,
} from "@/tests/support/catalog";
import { jpeg, png } from "@/tests/support/images";

/**
 * El zip se arma a mano (`lib/zip.ts`), así que lo abren `unzip` (verifica los
 * CRC) y el `zipfile` de Python, no el mismo código que lo escribió.
 */

const folder = mkdtempSync(join(tmpdir(), "zip-"));

afterAll(() => {
  rmSync(folder, { recursive: true, force: true });
});

/** Escribe el zip y devuelve su ruta, para dárselo a `unzip`. */
function toDisk(zip: Buffer): string {
  const route = join(folder, `${randomUUID()}.zip`);
  writeFileSync(route, zip);
  return route;
}

/**
 * Los nombres, según el `zipfile` de Python: el `unzip` de macOS ignora la
 * bandera de UTF-8 al listar y mostraría «marr+n».
 */
function unzipNames(route: string): string[] {
  return JSON.parse(
    execFileSync(
      "python3",
      [
        "-I",
        "-c",
        "import json,sys,zipfile; print(json.dumps(zipfile.ZipFile(sys.argv[1]).namelist()))",
        route,
      ],
      { encoding: "utf8" },
    ),
  ) as string[];
}

function read(route: string, name: string): Buffer {
  return execFileSync("python3", [
    "-I",
    "-c",
    "import sys,zipfile; sys.stdout.buffer.write(zipfile.ZipFile(sys.argv[1]).read(sys.argv[2]))",
    route,
    name,
  ]);
}

describe("buildZip", () => {
  test("unzip lo abre, lo verifica y devuelve los mismos bytes", () => {
    const a = Buffer.from("hola");
    const b = Buffer.alloc(70_000, 7);
    const route = toDisk(
      buildZip([
        { name: "marrón/1.jpg", data: a },
        { name: "2.jpg", data: b },
      ]),
    );

    // `-t` recalcula el CRC de cada archivo.
    expect(execFileSync("unzip", ["-t", route], { encoding: "utf8" })).toMatch(
      /No errors detected/,
    );
    expect(unzipNames(route)).toEqual(["marrón/1.jpg", "2.jpg"]);
    expect(read(route, "marrón/1.jpg").equals(a)).toBe(true);
    expect(read(route, "2.jpg").equals(b)).toBe(true);
  });

  test.each(["", "/raiz.jpg", "../afuera.jpg", "a/../../b.jpg"])(
    "rechaza el nombre «%s»",
    (name) => {
      expect(() => buildZip([{ name, data: Buffer.from("x") }])).toThrow(
        TypeError,
      );
    },
  );
});

describe("zipEntryNames", () => {
  const k = "x";

  test("una carpeta por color, numeradas desde 1 en el orden que llegan", () => {
    expect(
      zipEntryNames([
        { color: "Negro", storageKey: k },
        { color: "Negro", storageKey: k },
        { color: "Rojo/Blanco", storageKey: k },
        { color: "Marrón", storageKey: k },
      ]),
    ).toEqual([
      "negro/1.jpg",
      "negro/2.jpg",
      "rojo-blanco/1.jpg",
      "marron/1.jpg",
    ]);
  });

  test("sin color, sueltas", () => {
    expect(
      zipEntryNames([
        { color: null, storageKey: k },
        { color: null, storageKey: k },
      ]),
    ).toEqual(["1.jpg", "2.jpg"]);
  });

  test("dos colores que dan la misma carpeta no se pisan", () => {
    expect(
      zipEntryNames([
        { color: "Negro/Rojo", storageKey: k },
        { color: "Negro Rojo", storageKey: k },
        { color: "Negro/Rojo", storageKey: k },
      ]),
    ).toEqual(["negro-rojo/1.jpg", "negro-rojo-2/1.jpg", "negro-rojo/2.jpg"]);
  });
});

describe("las fotos de un producto, contra la base y Storage", () => {
  let productId: string;
  const uploads: string[] = [];
  let colorId: string;

  beforeAll(async () => {
    // Una variante sin color (la de `createVariant`) y otra «Gris …» con
    // color, después; y una tercera que reutiliza las fotos de la gris.
    const single = await createVariant();
    productId = single.productId;
    const suffix = randomUUID().slice(0, 8);
    const [color] = await db.execute<{ id: string }>(sql`
      INSERT INTO colors (name, slug, hex_code)
      VALUES (${`Gris ${suffix}`}, ${`gris-${suffix}`}, '#888888')
      RETURNING id`);
    colorId = color.id;
    // `createVariant` dejó la suya sin color; esta otra se ordena después.
    const [gray] = await db.execute<{ id: string }>(sql`
      INSERT INTO product_variants (product_id, color_id, sort_order)
      VALUES (${productId}, ${colorId}, 1)
      RETURNING id`);

    for (const [variantId, file] of [
      [single.variantId, await jpeg(800, 600)],
      [gray.id, await png(600, 800)],
      [gray.id, await jpeg(500, 500)],
    ] as const) {
      const uploaded = await publishVariantImage({
        productId,
        variantId,
        file,
      });
      uploads.push(uploaded.id);
    }
  });

  afterAll(async () => {
    for (const id of uploads) await deleteVariantImage(id);
    await cleanCatalog();
    await db.execute(sql`DELETE FROM colors WHERE id = ${colorId}`);
  });

  test("trae las propias de cada color, en el orden del panel", async () => {
    const product = await readProductPhotos(productId);
    expect(product?.photos.map((f) => f.color)).toEqual([
      null,
      expect.stringMatching(/^Gris /),
      expect.stringMatching(/^Gris /),
    ]);
  });

  test("el zip trae JPG de la versión grande, con el orden y las carpetas", async () => {
    const product = await readProductPhotos(productId);
    const zip = await photosZip(product!);
    const route = toDisk(zip!);

    const names = unzipNames(route);
    expect(names).toEqual([
      "1.jpg",
      expect.stringMatching(/^gris-[0-9a-f]{8}\/1\.jpg$/),
      expect.stringMatching(/^gris-[0-9a-f]{8}\/2\.jpg$/),
    ]);

    // La vertical de 600 × 800 sale tal como la `-detail`: sin agrandar.
    const vertical = await sharp(read(route, names[1])).metadata();
    expect(vertical).toMatchObject({ format: "jpeg", width: 600, height: 800 });
    for (const name of names) {
      expect((await sharp(read(route, name)).metadata()).format).toBe("jpeg");
    }
  });

  test("las que un color reutiliza de otro no se repiten", async () => {
    const [borrowed] = await db.execute<{ id: string }>(sql`
      INSERT INTO product_variants (product_id, color_id, sort_order, images_source_id)
      SELECT ${productId}, c.id, 2, v.id
        FROM colors c, product_variants v
       WHERE c.slug = 'negro' AND v.color_id = ${colorId}
         AND v.product_id = ${productId}
      RETURNING id`);
    try {
      const product = await readProductPhotos(productId);
      expect(product?.photos).toHaveLength(3);
    } finally {
      if (borrowed) {
        await db.execute(
          sql`DELETE FROM product_variants WHERE id = ${borrowed.id}`,
        );
      }
    }
  });

  test("sin fotos no hay zip, y un producto que no existe es null", async () => {
    const empty = await createProduct();
    const product = await readProductPhotos(empty);
    expect(product?.photos).toEqual([]);
    expect(await photosZip(product!)).toBeNull();
    expect(await readProductPhotos(randomUUID())).toBeNull();
  });
});
