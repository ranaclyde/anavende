import { inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { db } from "@/db";
import { brands, categories, colors, products } from "@/db/schema";
import {
  createVariantInput,
  imageOrderInput,
} from "@/modules/catalog/variants/schemas";
import {
  deleteFiles,
  deleteVariantImage,
  productKeys,
  variantKeys,
  publishVariantImage,
  reorderVariantImages,
} from "@/modules/media/upload";
import { fileKey, SIZES } from "@/modules/media/sizes";
import { rejectsCall } from "@/tests/support/errors";
import { exists, jpeg } from "@/tests/support/images";

/**
 * Contra Postgres y contra Storage de verdad. Los bloques de «contra la base»
 * son secuenciales: comparten un producto y construyen sobre él.
 */
describe("validación (RF-16)", () => {
  const base = { productId: crypto.randomUUID(), colorId: null };

  test("una variante sin color y con stock cero es válida (la variante «Único»)", () => {
    expect(
      createVariantInput.safeParse({ ...base, stockTotal: 0 }).success,
    ).toBe(true);
  });

  /**
   * La columna admite negativos (RF-24), pero el negativo tiene que llegar por
   * una venta que descontó de más, no tipeado en un formulario.
   */
  test("un stock negativo escrito a mano se rechaza, aunque la columna lo admita", () => {
    expect(
      createVariantInput.safeParse({ ...base, stockTotal: -3 }).success,
    ).toBe(false);
  });

  test("media unidad no existe", () => {
    expect(
      createVariantInput.safeParse({ ...base, stockTotal: 2.5 }).success,
    ).toBe(false);
  });

  test("el stock llega como número, no como texto", () => {
    expect(
      createVariantInput.safeParse({ ...base, stockTotal: "5" }).success,
    ).toBe(false);
  });

  test("un orden de seis imágenes se rechaza: entran cinco (RF-17)", () => {
    expect(
      imageOrderInput.safeParse({
        variantId: crypto.randomUUID(),
        ids: Array.from({ length: 6 }, () => crypto.randomUUID()),
      }).success,
    ).toBe(false);
  });
});

describe("contra la base y contra Storage", () => {
  const brand = String(Date.now());

  let brandId = "";
  let categoryId = "";
  let black = "";
  let white = "";
  let product = "";
  let blackVariant = "";
  let whiteVariant = "";
  const created: string[] = [];

  async function oneRow(query: ReturnType<typeof sql>) {
    const [f] = await db.execute<{ id: string }>(query);
    return f.id;
  }

  beforeAll(async () => {
    brandId = await oneRow(sql`
      INSERT INTO brands (name, slug)
      VALUES ('Prueba Variantes', ${`prueba-var-${brand}`}) RETURNING id`);
    categoryId = await oneRow(sql`
      INSERT INTO categories (name, slug)
      VALUES ('Prueba Variantes', ${`prueba-var-cat-${brand}`}) RETURNING id`);
    black = await oneRow(sql`
      INSERT INTO colors (name, slug, hex_code)
      VALUES (${`Negro ${brand}`}, ${`negro-${brand}`}, '#111111') RETURNING id`);
    white = await oneRow(sql`
      INSERT INTO colors (name, slug, hex_code)
      VALUES (${`Blanco ${brand}`}, ${`blanco-${brand}`}, '#eeeeee') RETURNING id`);

    product = await oneRow(sql`
      INSERT INTO products (name, slug, brand_id, category_id, price)
      VALUES ('Producto de variantes', ${`producto-var-${brand}`},
              ${brandId}, ${categoryId}, 1000) RETURNING id`);
    created.push(product);

    blackVariant = await oneRow(sql`
      INSERT INTO product_variants (product_id, color_id, stock_total)
      VALUES (${product}, ${black}, 10) RETURNING id`);
    whiteVariant = await oneRow(sql`
      INSERT INTO product_variants (product_id, color_id, stock_total)
      VALUES (${product}, ${white}, 4) RETURNING id`);
  });

  afterAll(async () => {
    // Por su propia función, que borra fila y archivos: la cascada se llevaría
    // las filas y dejaría los archivos en el bucket sin nada que los nombre.
    const remaining = await db.execute<{ id: string }>(sql`
      SELECT i.id FROM variant_images i
        JOIN product_variants v ON v.id = i.variant_id
       WHERE v.product_id = ANY(ARRAY[${sql.join(
         created.map((id) => sql`${id}::uuid`),
         sql`, `,
       )}])`);
    for (const r of remaining) {
      await deleteVariantImage(r.id).catch(() => {});
    }

    if (created.length) {
      await db.delete(products).where(inArray(products.id, created));
    }
    await db.delete(colors).where(inArray(colors.id, [black, white]));
    await db.delete(brands).where(inArray(brands.id, [brandId]));
    await db.delete(categories).where(inArray(categories.id, [categoryId]));
  });

  describe("restricciones de la base (§5.4)", () => {
    test("dos variantes del mismo color en un producto se rechazan", async () => {
      await rejectsCall(
        () =>
          db.execute(sql`
            INSERT INTO product_variants (product_id, color_id)
            VALUES (${product}, ${black})`),
        /variant_product_color_key|duplicate key/i,
      );
    });

    /**
     * La variante única choca por el COALESCE del índice: sin él, dos `color_id`
     * NULL no chocarían, porque en SQL NULL nunca es igual a NULL.
     */
    test("dos variantes SIN color en un producto se rechazan", async () => {
      await db.execute(
        sql`INSERT INTO product_variants (product_id) VALUES (${product})`,
      );
      await rejectsCall(
        () =>
          db.execute(
            sql`INSERT INTO product_variants (product_id) VALUES (${product})`,
          ),
        /variant_product_color_key|duplicate key/i,
      );
      await db.execute(sql`
        DELETE FROM product_variants
         WHERE product_id = ${product} AND color_id IS NULL`);
    });

    test("una variante que se reutiliza a sí misma se rechaza", async () => {
      await rejectsCall(
        () =>
          db.execute(sql`
            UPDATE product_variants SET images_source_id = id WHERE id = ${blackVariant}`),
        /images_source_not_self/i,
      );
    });

    test("un stock total negativo se acepta (RF-24, §5.4)", async () => {
      // Es la señal de que el stock del sistema y el del depósito no
      // coinciden: prohibirlo escondería la discrepancia.
      await db.execute(
        sql`UPDATE product_variants SET stock_total = -2 WHERE id = ${whiteVariant}`,
      );
      const [f] = await db.execute<{ total: number }>(
        sql`SELECT stock_total AS total FROM product_variants WHERE id = ${whiteVariant}`,
      );
      expect(f.total).toBe(-2);

      await db.execute(
        sql`UPDATE product_variants SET stock_total = 4 WHERE id = ${whiteVariant}`,
      );
    });

    test("bajar el total por debajo de lo reservado se rechaza", async () => {
      await db.execute(
        sql`UPDATE product_variants SET reserved_stock = 3 WHERE id = ${blackVariant}`,
      );
      await rejectsCall(
        () =>
          db.execute(
            sql`UPDATE product_variants SET stock_total = 1 WHERE id = ${blackVariant}`,
          ),
        /reserved_within_total/i,
      );
      await db.execute(
        sql`UPDATE product_variants SET reserved_stock = 0 WHERE id = ${blackVariant}`,
      );
    });
  });

  describe("reutilizar imágenes (§9.5)", () => {
    test("una variante que reutiliza las de otra no puede tener imágenes propias", async () => {
      await db.execute(sql`
        UPDATE product_variants SET images_source_id = ${blackVariant}
         WHERE id = ${whiteVariant}`);

      // §9.5 permite un salto, no una cadena: las fotos de una variante tienen
      // que salir de un solo lugar.
      await rejectsCall(() =>
        publishVariantImage({
          productId: product,
          variantId: whiteVariant,
          file: Buffer.from([]),
        }),
      );
    });
  });

  describe("orden y principal (RF-17)", () => {
    let photo: Buffer;
    const uploads: { id: string; storageKey: string }[] = [];

    const positions = async () =>
      db.execute<{ id: string; n: number }>(sql`
        SELECT id, sort_order AS n FROM variant_images
         WHERE variant_id = ${blackVariant} ORDER BY sort_order`);

    test("tres subidas quedan en 0, 1 y 2", async () => {
      photo = await jpeg(400, 300);
      for (let i = 0; i < 3; i++) {
        uploads.push(
          await publishVariantImage({
            productId: product,
            variantId: blackVariant,
            file: photo,
          }),
        );
      }
      expect((await positions()).map((x) => x.n)).toEqual([0, 1, 2]);
    });

    test("subir a una variante de OTRO producto con el id equivocado se rechaza", async () => {
      await rejectsCall(() =>
        publishVariantImage({
          productId: crypto.randomUUID(),
          variantId: blackVariant,
          file: photo,
        }),
      );
    });

    test("«hacer principal» deja la elegida en la posición 0", async () => {
      const order = (await positions()).map((x) => x.id);
      await reorderVariantImages(blackVariant, [order[2], order[0], order[1]]);

      const reordered = await positions();
      expect(reordered[0].id).toBe(order[2]);
      expect(reordered.map((x) => x.n)).toEqual([0, 1, 2]);
    });

    test("un orden al que le falta una imagen se rechaza", async () => {
      const order = (await positions()).map((x) => x.id);
      await rejectsCall(() => reorderVariantImages(blackVariant, [order[0]]));
    });

    test("un orden con una imagen repetida se rechaza", async () => {
      const order = (await positions()).map((x) => x.id);
      await rejectsCall(() =>
        reorderVariantImages(blackVariant, [order[0], order[0], order[1]]),
      );
    });

    /**
     * Sin renumerar, borrar la primera de tres deja [1, 2] y la próxima subida,
     * numerada por la cantidad, vuelve a ser 2: dos imágenes en la misma
     * posición y la portada cambiando sola entre recargas.
     */
    test("borrar la principal renumera las que quedan a 0 y 1, y se lleva sus archivos", async () => {
      const before = await positions();
      const deleted = uploads.find((s) => s.id === before[0].id)!;
      const keys = SIZES.map(({ suffix }) =>
        fileKey(deleted.storageKey, suffix),
      );

      await deleteVariantImage(before[0].id);

      expect((await positions()).map((x) => x.n)).toEqual([0, 1]);
      // De la tabla y no una lista fija: si se suma un tamaño, una lista a
      // mano dejaría pasar un archivo sin borrar.
      expect(await Promise.all(keys.map(exists))).toEqual(
        SIZES.map(() => false),
      );
    });

    test("la siguiente subida entra en la 2 sin repetir número, y va al final", async () => {
      const fourth = await publishVariantImage({
        productId: product,
        variantId: blackVariant,
        file: photo,
      });

      const withFourth = await positions();
      expect(withFourth.map((x) => x.n)).toEqual([0, 1, 2]);
      // Al final y no al frente: una subida que se pusiera de portada
      // cambiaría la vitrina sin que nadie lo pida.
      expect(withFourth.at(-1)!.id).toBe(fourth.id);
    });
  });

  describe("borrar se lleva los archivos", () => {
    let productFileKeys: string[];

    test("`clavesDeVariante` devuelve las claves de sus 3 imágenes", async () => {
      const variantFileKeys = await variantKeys(blackVariant);
      expect(variantFileKeys).toHaveLength(3 * SIZES.length);
    });

    test("`clavesDeProducto` junta las de todas sus variantes, y están en Storage", async () => {
      productFileKeys = await productKeys(product);
      expect(productFileKeys).toHaveLength(3 * SIZES.length);
      expect(await Promise.all(productFileKeys.map(exists))).toEqual(
        productFileKeys.map(() => true),
      );
    });

    /**
     * El camino de `deleteProduct`: leer las claves antes de borrar la
     * fila, porque la cascada se lleva `variant_images` y con ella la única
     * referencia a los archivos.
     */
    test("borrar el producto deja Storage sin ninguno de sus archivos", async () => {
      await db.delete(products).where(inArray(products.id, [product]));
      created.length = 0;
      await deleteFiles(productFileKeys);

      expect(await Promise.all(productFileKeys.map(exists))).toEqual(
        productFileKeys.map(() => false),
      );
    });

    test("y la cascada se llevó las filas de `variant_images`", async () => {
      const [{ n }] = await db.execute<{ n: number }>(sql`
        SELECT count(*)::int AS n FROM variant_images WHERE variant_id = ${blackVariant}`);
      expect(n).toBe(0);
    });
  });

  /**
   * «Negro/Blanco»: lo que sostiene la base (el orden no cuenta, el segundo
   * necesita primero y no lo repite) y lo que arma la vista `variant_colors`.
   */
  describe("dos colores", () => {
    let mixedVariant = "";
    let p3 = "";

    // Producto propio: «borrar se lleva los archivos» ya borró el de arriba.
    beforeAll(async () => {
      p3 = await oneRow(sql`
        INSERT INTO products (name, slug, brand_id, category_id, price)
        VALUES ('Producto bicolor', ${`producto-bicolor-${brand}`},
                ${brandId}, ${categoryId}, 1000) RETURNING id`);
      created.push(p3);
      await db.execute(sql`
        INSERT INTO product_variants (product_id, color_id)
        VALUES (${p3}, ${black}), (${p3}, ${white})`);
    });

    test("una variante Negro/Blanco convive con la Negro y la Blanco", async () => {
      mixedVariant = await oneRow(sql`
        INSERT INTO product_variants (product_id, color_id, secondary_color_id)
        VALUES (${p3}, ${black}, ${white}) RETURNING id`);
      expect(mixedVariant).toBeTruthy();
    });

    test("Blanco/Negro es la misma combinación y se rechaza", async () => {
      await rejectsCall(
        () =>
          db.execute(sql`
            INSERT INTO product_variants (product_id, color_id, secondary_color_id)
            VALUES (${p3}, ${white}, ${black})`),
        /variant_product_color_key|duplicate key/i,
      );
    });

    test("el segundo color no puede repetir al primero", async () => {
      await rejectsCall(
        () =>
          db.execute(sql`
            INSERT INTO product_variants (product_id, color_id, secondary_color_id)
            VALUES (${p3}, ${white}, ${white})`),
        /secondary_color_valid/i,
      );
    });

    test("sin primer color no hay segundo", async () => {
      await rejectsCall(
        () =>
          db.execute(sql`
            INSERT INTO product_variants (product_id, secondary_color_id)
            VALUES (${p3}, ${white})`),
        /secondary_color_valid/i,
      );
    });

    test("la vista arma el nombre, la dirección y las dos tintas", async () => {
      const [f] = await db.execute<{
        name: string;
        slug: string;
        hex: string;
        hex2: string;
      }>(sql`
        SELECT name, slug, hex_code AS hex, hex_code_2 AS hex2
          FROM variant_colors WHERE variant_id = ${mixedVariant}`);
      expect(f).toEqual({
        name: `Negro ${brand}/Blanco ${brand}`,
        slug: `negro-${brand}-blanco-${brand}`,
        hex: "#111111",
        hex2: "#eeeeee",
      });
    });

    test("la validación dice lo mismo antes de llegar a la base", () => {
      const base = {
        productId: crypto.randomUUID(),
        colorId: black,
        stockTotal: 0,
      };
      expect(
        createVariantInput.safeParse({ ...base, secondaryColorId: white })
          .success,
      ).toBe(true);
      expect(
        createVariantInput.safeParse({ ...base, secondaryColorId: black })
          .success,
      ).toBe(false);
      expect(
        createVariantInput.safeParse({
          ...base,
          colorId: null,
          secondaryColorId: white,
        }).success,
      ).toBe(false);
      // Quien no conoce el campo sigue mandando lo de siempre.
      expect(createVariantInput.parse(base).secondaryColorId).toBeNull();
    });

    test("se va, para no molestar a los bloques que siguen", async () => {
      await db.execute(sql`DELETE FROM products WHERE id = ${p3}`);
    });
  });

  describe("RN-11b sobre colores", () => {
    let p2 = "";
    let activeVariant = "";

    const usage = async (colorId: string) => {
      const [f] = await db.execute<{ active: number; total: number }>(sql`
        SELECT count(*) FILTER (WHERE is_active)::int AS active,
               count(*)::int AS total
          FROM (SELECT bool_or(v.is_active AND p.is_active) AS is_active
                  FROM product_variants v
                  JOIN products p ON p.id = v.product_id
                 WHERE v.color_id = ${colorId}
                 GROUP BY p.id) AS usos`);
      return f;
    };

    test("una variante activa de un producto activo bloquea desactivar el color", async () => {
      p2 = await oneRow(sql`
        INSERT INTO products (name, slug, brand_id, category_id, price, is_active)
        VALUES ('Producto RN11b', ${`producto-rn11b-${brand}`},
                ${brandId}, ${categoryId}, 1000, true) RETURNING id`);
      created.push(p2);

      activeVariant = await oneRow(sql`
        INSERT INTO product_variants (product_id, color_id, is_active)
        VALUES (${p2}, ${black}, true) RETURNING id`);

      expect(await usage(black)).toEqual({ active: 1, total: 1 });
    });

    test("con la variante desactivada ya no bloquea, pero sigue contando como uso (RN-11)", async () => {
      await db.execute(
        sql`UPDATE product_variants SET is_active = false WHERE id = ${activeVariant}`,
      );
      // `active` decide si se puede desactivar el color; `total`, si se puede
      // borrar.
      expect(await usage(black)).toEqual({ active: 0, total: 1 });
    });
  });
});
