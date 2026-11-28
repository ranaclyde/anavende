import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, describe, expect, test } from "vitest";

import { db } from "@/db";
import {
  whatsappLink,
  purchaseMessage,
  availabilityMessage,
} from "@/lib/whatsapp";
import {
  readProductDetail,
  initialVariant,
} from "@/modules/catalog/products/product-detail";
import { cleanCatalog, createProduct } from "@/tests/support/catalog";

/**
 * La consulta de la ficha guarda tres reglas que fallan en silencio: el orden
 * de los colores, el respaldo de imágenes (§9.5) y la exclusión de variantes
 * desactivadas. Los mensajes de WhatsApp van acá porque son la otra mitad de
 * la pantalla.
 */
const created: string[] = [];

/**
 * El nombre lleva sufijo, no solo el slug: `colors_name_key` es único por
 * `lower(name)` y chocaría con los colores del seed. Va al final para que el
 * orden alfabético siga siendo el del prefijo.
 */
async function createColor(
  name: string,
  hex = "#1c1e21",
): Promise<{ id: string; name: string }> {
  const suffix = randomUUID().slice(0, 8);
  const full = `${name} ${suffix}`;
  const [color] = await db.execute<{ id: string }>(sql`
    INSERT INTO colors (name, slug, hex_code)
    VALUES (${full}, ${`${name.toLowerCase()}-${suffix}`}, ${hex})
    RETURNING id`);
  created.push(color.id);
  return { id: color.id, name: full };
}

async function createVariantOf(
  productId: string,
  v: {
    colorId?: string | null;
    stock?: number;
    reserved?: number;
    order?: number;
    isActive?: boolean;
    imagesSourceId?: string | null;
  } = {},
): Promise<string> {
  const [row] = await db.execute<{ id: string }>(sql`
    INSERT INTO product_variants
      (product_id, color_id, stock_total, reserved_stock, sort_order,
       is_active, images_source_id)
    VALUES (${productId}, ${v.colorId ?? null}, ${v.stock ?? 0},
            ${v.reserved ?? 0}, ${v.order ?? 0}, ${v.isActive ?? true},
            ${v.imagesSourceId ?? null})
    RETURNING id`);
  return row.id;
}

/**
 * Una fila de `variant_images` sin subir nada a Storage: la consulta solo lee
 * `storage_key` y `alt_text`.
 */
async function createImage(
  variantId: string,
  key: string,
  order = 0,
): Promise<void> {
  await db.execute(sql`
    INSERT INTO variant_images (variant_id, storage_key, alt_text, width, height, bytes, sort_order)
    VALUES (${variantId}, ${key}, ${null}, 600, 600, 1000, ${order})`);
}

async function slugOf(productId: string): Promise<string> {
  const [row] = await db.execute<{ slug: string }>(
    sql`SELECT slug FROM products WHERE id = ${productId}`,
  );
  return row.slug;
}

afterAll(async () => {
  await cleanCatalog();
  for (const id of created.splice(0)) {
    await db.execute(sql`DELETE FROM colors WHERE id = ${id}`);
  }
});

describe("leerFicha (RF-03)", () => {
  test("un slug que no existe devuelve null, no una excepción", async () => {
    expect(await readProductDetail("no-existe-este-producto")).toBeNull();
  });

  /**
   * RN-05. Igual que uno inexistente a propósito: distinguirlos contaría que
   * existe, que es lo que la baja quiso ocultar.
   */
  test("un producto desactivado devuelve null, igual que uno inexistente", async () => {
    const productId = await createProduct();
    const slug = await slugOf(productId);

    expect(await readProductDetail(slug)).not.toBeNull();

    await db.execute(
      sql`UPDATE products SET is_active = false WHERE id = ${productId}`,
    );

    expect(await readProductDetail(slug)).toBeNull();
  });

  /**
   * Sin desempate el orden lo decide el UUID de la variante, y el color que
   * se abre por omisión cambia entre dos cargas de la misma pantalla.
   */
  test("las variantes salen por sort_order y el nombre desempata", async () => {
    const productId = await createProduct();
    const red = await createColor("Rojo", "#8f2b2b");
    const blue = await createColor("Azul", "#26456e");
    const green = await createColor("Verde", "#2b8f4b");

    // A propósito en desorden y con dos empatados en 0.
    await createVariantOf(productId, { colorId: green.id, order: 1 });
    await createVariantOf(productId, { colorId: red.id, order: 0 });
    await createVariantOf(productId, { colorId: blue.id, order: 0 });

    const productDetail = await readProductDetail(await slugOf(productId));

    expect(productDetail?.variants.map((v) => v.colorName)).toEqual([
      blue.name,
      red.name,
      green.name,
    ]);
  });

  test("una variante desactivada no aparece en la ficha", async () => {
    const productId = await createProduct();
    const black = await createColor("Negro");
    const white = await createColor("Blanco", "#f4f5f6");

    await createVariantOf(productId, { colorId: black.id });
    await createVariantOf(productId, { colorId: white.id, isActive: false });

    const productDetail = await readProductDetail(await slugOf(productId));

    expect(productDetail?.variants).toHaveLength(1);
    expect(productDetail?.variants[0].colorName).toBe(black.name);
  });

  /**
   * §9.5: sin el `coalesce(images_source_id, id)` la que reutiliza sale con la
   * galería vacía, que es un estado real y no se distingue de un error.
   */
  test("una variante que reutiliza imágenes muestra las de su fuente", async () => {
    const productId = await createProduct();
    const black = await createColor("Negro");
    const gray = await createColor("Gris", "#8a8a8a");

    const source = await createVariantOf(productId, {
      colorId: black.id,
      order: 0,
    });
    await createImage(source, "productos/x/fuente/1", 0);
    await createImage(source, "productos/x/fuente/2", 1);

    await createVariantOf(productId, {
      colorId: gray.id,
      order: 1,
      imagesSourceId: source,
    });

    const productDetail = await readProductDetail(await slugOf(productId));
    const [withPhotos, reusing] = productDetail!.variants;

    expect(withPhotos.images).toHaveLength(2);
    expect(reusing.images).toHaveLength(2);
    expect(reusing.images.map((i) => i.large)).toEqual(
      withPhotos.images.map((i) => i.large),
    );
    // Dos tamaños del mismo archivo (§9.2).
    expect(withPhotos.images[0].large).toContain("detail");
    expect(withPhotos.images[0].thumbnail).toContain("thumb");
  });

  test("las imágenes salen en el orden en que la vendedora las dejó", async () => {
    const productId = await createProduct();
    const variant = await createVariantOf(productId);

    await createImage(variant, "productos/x/v/tercera", 2);
    await createImage(variant, "productos/x/v/primera", 0);
    await createImage(variant, "productos/x/v/segunda", 1);

    const productDetail = await readProductDetail(await slugOf(productId));

    expect(
      productDetail?.variants[0].images.map((i) =>
        i.large.includes("primera")
          ? "primera"
          : i.large.includes("segunda")
            ? "segunda"
            : "tercera",
      ),
    ).toEqual(["primera", "segunda", "tercera"]);
  });

  /**
   * RF-24 permite stock negativo. La vista lo lleva a cero, no la consulta:
   * si lo acotara acá, el panel y la tienda leerían números distintos.
   */
  test("el disponible llega crudo, negativo incluido", async () => {
    const productId = await createProduct();
    await createVariantOf(productId, { stock: -3 });

    const productDetail = await readProductDetail(await slugOf(productId));

    expect(productDetail?.variants[0].available).toBe(-3);
  });

  test("lo reservado no está disponible (§8.1)", async () => {
    const productId = await createProduct();
    await createVariantOf(productId, { stock: 10, reserved: 4 });

    const productDetail = await readProductDetail(await slugOf(productId));

    expect(productDetail?.variants[0].available).toBe(6);
  });

  test("un producto sin ninguna variante devuelve la lista vacía, no null", async () => {
    const productId = await createProduct();

    const productDetail = await readProductDetail(await slugOf(productId));

    expect(productDetail).not.toBeNull();
    expect(productDetail?.variants).toEqual([]);
  });
});

describe("varianteInicial (?color= de RF-03)", () => {
  const variants = [
    {
      id: "v-negro",
      colorSlug: "negro",
      colorName: "Negro",
      colorHex: "#000",
      colorHex2: null,
      available: 1,
      images: [],
    },
    {
      id: "v-blanco",
      colorSlug: "blanco",
      colorName: "Blanco",
      colorHex: "#fff",
      colorHex2: null,
      available: 1,
      images: [],
    },
  ];

  test("sin parámetro abre en la primera", () => {
    expect(initialVariant(variants, undefined)).toBe(0);
  });

  test("con un color válido abre en ese", () => {
    expect(initialVariant(variants, "blanco")).toBe(1);
  });

  /** Un enlace viejo no merece un 404: el producto sigue estando. */
  test("un color que no existe cae en la primera, no falla", () => {
    expect(initialVariant(variants, "fucsia")).toBe(0);
  });

  test("sin variantes devuelve -1, que es un estado real", () => {
    expect(initialVariant([], "negro")).toBe(-1);
  });
});

describe("enlaces de WhatsApp (RF-04, RF-03)", () => {
  const product = {
    name: "Teclado Mecánico K120",
    brand: "Logitech",
    color: "Negro",
    url: "https://anavende.test/productos/teclado-k120?color=negro",
  };

  test("el mensaje de compra lleva cantidad y precio; el de disponibilidad, ninguno", () => {
    const purchase = purchaseMessage(product, 2, "$ 24.500,00");
    expect(purchase).toContain("Cantidad: 2");
    expect(purchase).toContain("$ 24.500,00");
    expect(purchase).toContain(product.url);

    const query = availabilityMessage(product);
    expect(query).not.toContain("Cantidad");
    expect(query).not.toContain("24.500");
    expect(query).toContain("Teclado Mecánico K120 (Logitech)");
    expect(query).toContain("Color: negro");
  });

  test("un producto sin color no escribe el renglón del color", () => {
    const withoutColor = { ...product, color: null };
    expect(availabilityMessage(withoutColor)).not.toContain("Color:");
  });

  /** Sin escapar, el `$` corta el texto en algunos clientes y los saltos de línea se pierden. */
  test("acentos, saltos de línea y el $ viajan escapados", () => {
    const link = whatsappLink(
      "+5491122334455",
      purchaseMessage(product, 1, "$ 24.500,00"),
    );

    expect(link).toContain("%0A"); // salto de línea
    expect(link).toContain("%24"); // el signo peso
    expect(link).toContain("%C3%A1"); // la á de «Mecánico»
    expect(link).not.toContain("\n");

    const text = decodeURIComponent(new URL(link).searchParams.get("text")!);
    expect(text).toContain("Teclado Mecánico K120");
    expect(text.split("\n").length).toBeGreaterThan(3);
  });

  /**
   * `wa.me` quiere solo dígitos. El número se guarda normalizado, pero una
   * fila escrita a mano con guiones rompería el enlace en silencio.
   */
  test("el número se limpia: sin +, sin espacios, sin guiones", () => {
    const expected = "https://wa.me/5491122334455";
    for (const phone of [
      "+5491122334455",
      "+54 9 11 2233-4455",
      "5491122334455",
    ]) {
      expect(whatsappLink(phone, "hola").startsWith(expected)).toBe(true);
    }
  });
});
