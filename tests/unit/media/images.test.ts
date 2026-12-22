import { inArray, sql } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { db } from "@/db";
import { brands, categories, products } from "@/db/schema";
import { processImage } from "@/modules/media/process";
import {
  deleteVariantImage,
  logoKeys,
  publishVariantImage,
  publishLogo,
  removeLogo,
} from "@/modules/media/upload";
import { fileKey, SIZES, LOGO_SIZES } from "@/modules/media/sizes";
import { rejectsCall } from "@/tests/support/errors";
import { storage, exists, jpeg } from "@/tests/support/images";

/**
 * La canalización de imágenes contra Storage de verdad (RF-17, §9.1, §9.2,
 * §9.4). Prueba las funciones y no el Route Handler, que necesita sesión de
 * admin; sobre todo, que no queden huérfanos en Storage, que nadie ve.
 */

describe("conversión (§9.2)", () => {
  let large: Buffer;
  let processed: Awaited<ReturnType<typeof processImage>>;

  beforeAll(async () => {
    // Calidad 100 y ruido: con un color plano el JPG pesaría 40 KB y no
    // ejercitaría nada de lo que pesa.
    large = await jpeg(3000, 2000, 100);
    processed = await processImage(large);
  });

  test("el JPG de entrada pesa varios MB de verdad", () => {
    expect(large.byteLength).toBeGreaterThan(5 * 1024 * 1024);
  });

  test("salen exactamente cuatro versiones", () => {
    expect(processed.versions).toHaveLength(4);
  });

  test.each(
    SIZES.filter((t) => t.suffix !== "og").map(
      (t) => [t.suffix, t.width] as const,
    ),
  )("%s: es WEBP y mide %ipx de ancho", (suffix, width) => {
    const v = processed.versions.find((x) => x.suffix === suffix)!;
    // «RIFF» abre todo WEBP; la extensión la pone quien guarda.
    expect(v.body.subarray(0, 4).toString("ascii")).toBe("RIFF");
    expect(v.width).toBe(width);
  });

  // La única que NO es WEBP: si esto se cae, la ficha se comparte sin foto.
  test("og: es JPEG y mide exactamente 1200×630", () => {
    const og = processed.versions.find((x) => x.suffix === "og")!;
    // FF D8 FF: los tres primeros bytes de todo JPEG.
    expect([...og.body.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
    expect({ width: og.width, height: og.height }).toEqual({
      width: 1200,
      height: 630,
    });
  });

  test("las cuatro pesan menos que el original", () => {
    expect(processed.versions.every((v) => v.bytes < large.byteLength)).toBe(
      true,
    );
  });
});

describe("`withoutEnlargement` (§9.2)", () => {
  let widthOf: (suffix: string) => number;
  let dimensions: { width: number; height: number };

  beforeAll(async () => {
    const small = await jpeg(300, 200, 100);
    const p = await processImage(small);
    widthOf = (suffix) => p.versions.find((v) => v.suffix === suffix)!.width;
    dimensions = { width: p.width, height: p.height };
  });

  test("una imagen de 300px sí se reduce a 200px en el thumb", () => {
    expect(widthOf("thumb")).toBe(200);
  });

  test("pero no se agranda a 600 ni a 1400: se queda en 300px", () => {
    // Agrandar no agrega información: da un archivo más pesado y más borroso
    // que el original.
    expect(widthOf("card")).toBe(300);
    expect(widthOf("detail")).toBe(300);
  });

  // La `og` tiene lienzo fijo: la foto chica sale centrada, no estirada.
  test("la og igual sale de 1200×630, con la foto chica centrada", () => {
    expect(widthOf("og")).toBe(1200);
  });

  test("las medidas registradas son las reales, no las nominales", () => {
    // Y NO las del lienzo de la `og`: es de 1200×630 y no cuenta como «la
    // más grande», porque no es una versión de la galería.
    expect(dimensions).toEqual({ width: 300, height: 200 });
  });
});

describe("EXIF (§9.2, §16)", () => {
  /**
   * Orientación 6 = «rotar 90°»: una foto apaisada que hay que mostrar de pie.
   *
   * Con `withMetadata({orientation})` y NO con
   * `withExif({IFD0:{Orientation}})`: esa deja `orientation: 1` y el test
   * pasaría sin nada que rotar.
   */
  const rotated = () =>
    sharp({
      create: { width: 400, height: 200, channels: 3, background: "#832833" },
    })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();

  const withExif = () =>
    sharp({
      create: { width: 400, height: 200, channels: 3, background: "#832833" },
    })
      .withExif({ IFD0: { Make: "AnaVende Test", Model: "XT-500" } })
      .jpeg()
      .toBuffer();

  test("el archivo de prueba realmente lleva orientación 6", async () => {
    expect((await sharp(await rotated()).metadata()).orientation).toBe(6);
  });

  test("una foto con orientación EXIF sale derecha (400×200 → 200×400)", async () => {
    const oriented = await processImage(await rotated());
    expect({ width: oriented.width, height: oriented.height }).toEqual({
      width: 200,
      height: 400,
    });
  });

  test("el de prueba entra con EXIF", async () => {
    expect((await sharp(await withExif()).metadata()).exif).toBeDefined();
  });

  /**
   * Lo que no es orientación no sobrevive. Ahí viven la marca y el modelo del
   * teléfono y, en una foto sacada de verdad, las COORDENADAS de dónde se
   * sacó: publicar el catálogo publicaría la casa de Ana (§16).
   */
  test("el resto del EXIF no viaja: no queda marca ni modelo del equipo", async () => {
    const processed = await processImage(await withExif());
    const detail = processed.versions.find((v) => v.suffix === "detail")!;
    expect((await sharp(detail.body).metadata()).exif).toBeFalsy();
  });
});

describe("lo que no se acepta (§9.1, RF-17)", () => {
  test("un archivo vacío", async () => {
    await rejectsCall(() => processImage(Buffer.alloc(0)));
  });

  test("un HTML disfrazado de .jpg", async () => {
    await rejectsCall(() =>
      processImage(Buffer.from("<html><script>alert(1)</script></html>")),
    );
  });

  test("un GIF, que no está entre los formatos aceptados", async () => {
    await rejectsCall(() =>
      processImage(Buffer.from("GIF89a" + " ".repeat(64), "binary")),
    );
  });

  test("un JPG con la firma correcta y el contenido roto", async () => {
    // La firma es lo único que mira quien confía en la extensión. Acá se
    // decodifica de verdad, así que un archivo que empieza bien y sigue mal
    // no pasa.
    await rejectsCall(() =>
      processImage(
        Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(500)]),
      ),
    );
  });

  test("un archivo de más de 10 MB", async () => {
    await rejectsCall(() =>
      processImage(
        Buffer.concat([
          Buffer.from([0xff, 0xd8, 0xff]),
          Buffer.alloc(11 * 1024 * 1024),
        ]),
      ),
    );
  });
});

describe("publicación y limpieza (§9.1, §9.4)", () => {
  const brand = String(Date.now());
  const createdProducts: string[] = [];

  let brandId = "";
  let categoryId = "";
  let product = "";
  let variant = "";
  let large: Buffer;
  let extra: Buffer;
  let published: Awaited<ReturnType<typeof publishVariantImage>>;

  async function oneRow(query: ReturnType<typeof sql>) {
    const [f] = await db.execute<{ id: string }>(query);
    return f.id;
  }

  beforeAll(async () => {
    large = await jpeg(3000, 2000, 100);
    extra = await jpeg(800, 600, 100);

    brandId = await oneRow(sql`
      INSERT INTO brands (name, slug)
      VALUES ('Prueba Imagen', ${`prueba-imagen-${brand}`}) RETURNING id`);
    categoryId = await oneRow(sql`
      INSERT INTO categories (name, slug)
      VALUES ('Prueba Imagen', ${`prueba-imagen-cat-${brand}`}) RETURNING id`);
    product = await oneRow(sql`
      INSERT INTO products (name, slug, brand_id, category_id, price)
      VALUES ('Producto de prueba', ${`producto-prueba-${brand}`},
              ${brandId}, ${categoryId}, 1000) RETURNING id`);
    createdProducts.push(product);

    variant = await oneRow(sql`
      INSERT INTO product_variants (product_id) VALUES (${product}) RETURNING id`);
  });

  afterAll(async () => {
    const remaining = await db.execute<{ id: string }>(sql`
      SELECT i.id FROM variant_images i
        JOIN product_variants v ON v.id = i.variant_id
       WHERE v.product_id = ANY(ARRAY[${sql.join(
         createdProducts.map((id) => sql`${id}::uuid`),
         sql`, `,
       )}])`);
    for (const r of remaining) {
      await deleteVariantImage(r.id).catch(() => {});
    }

    await db.delete(products).where(inArray(products.id, createdProducts));
    await db.delete(brands).where(inArray(brands.id, [brandId]));
    await db.delete(categories).where(inArray(categories.id, [categoryId]));
  });

  describe("de punta a punta", () => {
    test("los tres WEBP están en Storage y se leen por HTTPS", async () => {
      published = await publishVariantImage({
        productId: product,
        variantId: variant,
        file: large,
        altText: "Imagen de prueba",
      });

      const present = await Promise.all(
        SIZES.map(({ suffix }) =>
          exists(fileKey(published.storageKey, suffix)),
        ),
      );
      expect(present).toEqual(SIZES.map(() => true));
    });

    test("queda la fila, con la clave base y en la posición 0", async () => {
      const [row] = await db.execute<{
        storageKey: string;
        sortOrder: number;
      }>(sql`
        SELECT storage_key AS "storageKey", sort_order AS "sortOrder"
          FROM variant_images WHERE id = ${published.id}`);

      expect(row).toBeDefined();
      // Sin sufijo ni extensión: la fila nombra las TRES versiones a la vez
      // (§9.2). Guardar «…-card.webp» ataría la fila a un tamaño.
      expect(row.storageKey).toBe(published.storageKey);
      expect(row.storageKey.endsWith(".webp")).toBe(false);
      expect(row.sortOrder).toBe(0);
    });

    test("la undécima imagen de una variante se rechaza (RF-17)", async () => {
      for (let i = 1; i < 10; i++) {
        await publishVariantImage({
          productId: product,
          variantId: variant,
          file: extra,
        });
      }

      await rejectsCall(() =>
        publishVariantImage({
          productId: product,
          variantId: variant,
          file: extra,
        }),
      );
    });
  });

  /**
   * Si Storage falla a mitad no queda nada: ni archivos ni fila.
   *
   * La variante vacía va en OTRO producto: `variant_product_color_key` impide
   * dos sin color en el mismo, y reusar la que ya tiene diez fallaría por el
   * tope.
   */
  describe("sin huérfanos cuando falla a mitad", () => {
    test("una subida cortada en el tercer tamaño no deja nada", async () => {
      const product2 = await oneRow(sql`
        INSERT INTO products (name, slug, brand_id, category_id, price)
        VALUES ('Producto de prueba 2', ${`producto-prueba2-${brand}`},
                ${brandId}, ${categoryId}, 1000) RETURNING id`);
      createdProducts.push(product2);

      const empty = await oneRow(sql`
        INSERT INTO product_variants (product_id) VALUES (${product2}) RETURNING id`);

      const [{ n: before }] = await db.execute<{ n: number }>(
        sql`SELECT count(*)::int AS n FROM variant_images`,
      );

      const real = storage.put.bind(storage);
      const uploaded: string[] = [];
      let calls = 0;
      storage.put = async (key, body, type) => {
        if (++calls === 3) throw new Error("Storage caído a propósito");
        await real(key, body, type);
        uploaded.push(key);
      };

      try {
        await rejectsCall(() =>
          publishVariantImage({
            productId: product2,
            variantId: empty,
            file: extra,
          }),
        );
      } finally {
        storage.put = real;
      }

      expect(uploaded).toHaveLength(2);

      // Los dos que SÍ habían subido tienen que haberse borrado solos.
      expect(await Promise.all(uploaded.map(exists))).toEqual([false, false]);

      const [{ n: after }] = await db.execute<{ n: number }>(
        sql`SELECT count(*)::int AS n FROM variant_images`,
      );
      expect(after).toBe(before);
    });
  });

  describe("el logo de marca (RF-18)", () => {
    let logoKey = "";
    let second = "";
    let firstLogoKeys: string[] = [];
    let secondLogoKeys: string[] = [];

    test("genera DOS tamaños, no tres, y no genera `-detail`", async () => {
      ({ logoKey } = await publishLogo({
        target: "marca",
        id: brandId,
        file: await jpeg(900, 300, 100),
      }));
      firstLogoKeys = LOGO_SIZES.map((t) => fileKey(logoKey, t.suffix));

      expect(firstLogoKeys).toHaveLength(2);
      // Un logo no tiene dónde usar 1400px: sería un archivo por marca que
      // nadie pide nunca.
      expect(await exists(fileKey(logoKey, "detail"))).toBe(false);
      expect(await Promise.all(firstLogoKeys.map(exists))).toEqual([
        true,
        true,
      ]);
    });

    test("`brands.logo_key` guarda la clave, no la URL", async () => {
      const [f] = await db.execute<{ logoKey: string }>(
        sql`SELECT logo_key AS "logoKey" FROM brands WHERE id = ${brandId}`,
      );
      expect(f.logoKey).toBe(logoKey);
      expect(f.logoKey.startsWith("http")).toBe(false);
    });

    /**
     * Lo que más fácil se olvida: sin esto, cada corrección de logo deja un
     * juego de archivos que nadie muestra y nadie encuentra.
     */
    test("reemplazar genera una clave nueva y borra los archivos del anterior", async () => {
      ({ logoKey: second } = await publishLogo({
        target: "marca",
        id: brandId,
        file: await jpeg(600, 600, 100),
      }));
      secondLogoKeys = LOGO_SIZES.map((t) => fileKey(second, t.suffix));

      expect(second).not.toBe(logoKey);
      expect(await Promise.all(firstLogoKeys.map(exists))).toEqual([
        false,
        false,
      ]);
      expect(await Promise.all(secondLogoKeys.map(exists))).toEqual([
        true,
        true,
      ]);
    });

    test("`clavesDelLogo` devuelve lo que hay que borrar al borrar la marca", async () => {
      expect(await logoKeys("marca", brandId)).toHaveLength(2);
    });

    test("quitar el logo borra los archivos, no solo la referencia", async () => {
      await removeLogo("marca", brandId);

      expect(await Promise.all(secondLogoKeys.map(exists))).toEqual([
        false,
        false,
      ]);

      const [f] = await db.execute<{ logoKey: string | null }>(
        sql`SELECT logo_key AS "logoKey" FROM brands WHERE id = ${brandId}`,
      );
      expect(f.logoKey).toBeNull();
    });

    test("una marca sin logo no tiene nada que borrar", async () => {
      expect(await logoKeys("marca", brandId)).toHaveLength(0);
    });
  });

  /**
   * FA-21. Es un destino más de la misma tabla que el logo, así que lo que se
   * prueba es que esté bien conectado: su columna, su carpeta, y que reemplazar
   * y quitar limpien igual.
   */
  describe("la imagen de categoría (FA-21)", () => {
    let first = "";
    let second = "";

    test("se guarda en `categories.image_key`, bajo `categorias/`", async () => {
      ({ logoKey: first } = await publishLogo({
        target: "categoria",
        id: categoryId,
        file: await jpeg(800, 800, 100),
      }));

      expect(first.startsWith(`categorias/${categoryId}/`)).toBe(true);
      expect(
        await Promise.all(
          LOGO_SIZES.map((t) => exists(fileKey(first, t.suffix))),
        ),
      ).toEqual([true, true]);

      const [f] = await db.execute<{ imageKey: string }>(
        sql`SELECT image_key AS "imageKey" FROM categories WHERE id = ${categoryId}`,
      );
      expect(f.imageKey).toBe(first);
    });

    test("reemplazarla borra los archivos de la anterior", async () => {
      ({ logoKey: second } = await publishLogo({
        target: "categoria",
        id: categoryId,
        file: await jpeg(600, 600, 100),
      }));

      expect(
        await Promise.all(
          LOGO_SIZES.map((t) => exists(fileKey(first, t.suffix))),
        ),
      ).toEqual([false, false]);
      expect(await logoKeys("categoria", categoryId)).toHaveLength(2);
    });

    test("quitarla borra los archivos y deja la columna en NULL", async () => {
      await removeLogo("categoria", categoryId);

      expect(
        await Promise.all(
          LOGO_SIZES.map((t) => exists(fileKey(second, t.suffix))),
        ),
      ).toEqual([false, false]);

      const [f] = await db.execute<{ imageKey: string | null }>(
        sql`SELECT image_key AS "imageKey" FROM categories WHERE id = ${categoryId}`,
      );
      expect(f.imageKey).toBeNull();
    });
  });

  describe("borrar quita los archivos, no solo la fila (RF-17)", () => {
    test("borrar la imagen la saca también de Storage, y saca la fila", async () => {
      const keys = SIZES.map(({ suffix }) =>
        fileKey(published.storageKey, suffix),
      );

      await deleteVariantImage(published.id);

      // Derivado de la tabla: una lista a mano no vería una versión nueva.
      expect(await Promise.all(keys.map(exists))).toEqual(
        SIZES.map(() => false),
      );

      const remaining = await db.execute(
        sql`SELECT id FROM variant_images WHERE id = ${published.id}`,
      );
      expect(remaining).toHaveLength(0);
    });
  });
});
