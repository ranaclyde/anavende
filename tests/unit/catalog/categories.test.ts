import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, describe, expect, test } from "vitest";

import { db } from "@/db";
import {
  whatsappLink,
  noResultsMessage,
  generalInquiryMessage,
} from "@/lib/whatsapp";
import { normalizeText } from "@/lib/text";
import {
  productCountText,
  splitCategories,
  type ShopCategory,
} from "@/modules/catalog/products/categories";
import { readShopCategories } from "@/modules/catalog/products/shop-categories";
import { cleanCatalog, createProduct } from "@/tests/support/catalog";

/** Página de categorías — RF-35. */

const loose = { products: [] as string[], categories: [] as string[] };

afterAll(async () => {
  for (const id of loose.products.splice(0)) {
    await db.execute(sql`DELETE FROM products WHERE id = ${id}`);
  }
  await cleanCatalog();
  for (const id of loose.categories.splice(0)) {
    await db.execute(sql`DELETE FROM categories WHERE id = ${id}`);
  }
});

async function createCategory(
  isActive: boolean,
): Promise<{ id: string; name: string }> {
  const suffix = randomUUID().slice(0, 8);
  const name = `Vacía ${suffix}`;
  const [row] = await db.execute<{ id: string }>(sql`
    INSERT INTO categories (name, slug, is_active)
    VALUES (${name}, ${`vacia-${suffix}`}, ${isActive})
    RETURNING id`);
  loose.categories.push(row.id);
  return { id: row.id, name };
}

describe("leerCategoriasDeLaTienda (RF-35)", () => {
  test("cuenta solo los productos activos, y no trae las vacías ni las inactivas", async () => {
    const productId = await createProduct();
    const [{ categoryId, brandId }] = await db.execute<{
      categoryId: string;
      brandId: string;
    }>(sql`
      SELECT category_id AS "categoryId", brand_id AS "brandId"
        FROM products WHERE id = ${productId}`);
    await db.execute(
      sql`UPDATE products SET is_active = true WHERE id = ${productId}`,
    );

    // Uno inactivo en la misma categoría: no se cuenta, porque el catálogo
    // no lo muestra.
    const suffix = randomUUID().slice(0, 8);
    const [inactiveProduct] = await db.execute<{ id: string }>(sql`
      INSERT INTO products (name, slug, brand_id, category_id, price, is_active)
      VALUES (${`Inactivo ${suffix}`}, ${`inactivo-${suffix}`}, ${brandId},
              ${categoryId}, '1000.00', false)
      RETURNING id`);
    loose.products.push(inactiveProduct.id);

    const empty = await createCategory(true);
    const inactiveCategory = await createCategory(false);

    const categories = await readShopCategories();
    const withOne = categories.find((c) => c.id === categoryId);

    expect(withOne?.quantity).toBe(1);
    expect(categories.some((c) => c.id === empty.id)).toBe(false);
    expect(categories.some((c) => c.id === inactiveCategory.id)).toBe(false);
  });

  test("vienen ordenadas por nombre sin distinguir acentos ni mayúsculas", async () => {
    // Con un orden por bytes, «É» va después de toda la «e» minúscula. Cada
    // una necesita un producto activo: las vacías no vienen.
    const suffix = randomUUID().slice(0, 8);
    const ids: string[] = [];
    for (const name of [`eco ${suffix}`, `Ébano ${suffix}`]) {
      const productId = await createProduct();
      const [{ categoryId }] = await db.execute<{ categoryId: string }>(sql`
        UPDATE products SET is_active = true WHERE id = ${productId}
        RETURNING category_id AS "categoryId"`);
      await db.execute(
        sql`UPDATE categories SET name = ${name} WHERE id = ${categoryId}`,
      );
      ids.push(categoryId);
    }

    const order = (await readShopCategories())
      .filter((c) => ids.includes(c.id))
      .map((c) => c.name);
    expect(order).toEqual([`Ébano ${suffix}`, `eco ${suffix}`]);
  });
});

function toShopCategory(
  name: string,
  quantity: number,
  featured = false,
): ShopCategory {
  return {
    id: name,
    slug: normalizeText(name),
    name,
    quantity,
    isFeatured: featured,
    thumbnailUrl: null,
    imageUrl: null,
  };
}

describe("repartirCategorias (DR §7.6)", () => {
  const categories = [
    toShopCategory("Auriculares", 14, true),
    toShopCategory("Cables", 6),
    toShopCategory("Micrófonos", 0, true),
    toShopCategory("Teclados", 9, true),
  ];

  test("sin búsqueda: destacadas con productos arriba, y también en la lista", () => {
    const r = splitCategories(categories, "", 7);
    expect(r.featured.map((c) => c.name)).toEqual(["Auriculares", "Teclados"]);
    expect(r.withProducts.map((c) => c.name)).toEqual([
      "Auriculares",
      "Cables",
      "Teclados",
    ]);
    // Una destacada sin productos no aparece en ningún lado.
    expect(r.total).toBe(3);
    expect(r.searching).toBe(false);
  });

  test("las destacadas respetan el tope de la home", () => {
    expect(splitCategories(categories, "", 1).featured).toHaveLength(1);
  });

  test("busca sin acentos ni mayúsculas, y mientras busca no hay destacadas", () => {
    const r = splitCategories(categories, "  AURÍCU ", 7);
    expect(r.featured).toEqual([]);
    expect(r.withProducts.map((c) => c.name)).toEqual(["Auriculares"]);
    expect(r.searching).toBe(true);

    expect(splitCategories(categories, "microfono", 7).total).toBe(0);
  });

  test("una búsqueda sin resultados da total cero", () => {
    const r = splitCategories(categories, "sillas", 7);
    expect(r.total).toBe(0);
    expect(r.withProducts).toEqual([]);
  });

  test("solo espacios no es buscar", () => {
    expect(splitCategories(categories, "   ", 7).searching).toBe(false);
  });
});

describe("productCountText", () => {
  test("singular y plural", () => {
    expect(productCountText(1)).toBe("1 producto");
    expect(productCountText(0)).toBe("0 productos");
    expect(productCountText(14)).toBe("14 productos");
  });
});

describe("mensajes de la página de categorías (RF-35)", () => {
  test("los dos textos de la especificación", () => {
    expect(noResultsMessage("  sillas ")).toBe(
      "¡Hola! Busqué «sillas» entre las categorías y no lo encontré. ¿Lo tienen o piensan traerlo?",
    );
    expect(generalInquiryMessage()).toBe(
      "¡Hola! Quería consultar por algo que no encontré entre las categorías de la tienda.",
    );
  });

  test("viajan codificados: comillas, acentos y signos de pregunta", () => {
    const link = whatsappLink("+5492920408825", noResultsMessage("micrófono"));
    expect(link.startsWith("https://wa.me/5492920408825?text=")).toBe(true);
    expect(decodeURIComponent(link.split("text=")[1])).toBe(
      noResultsMessage("micrófono"),
    );
    expect(link).not.toMatch(/[«»¿ ]/);
  });
});
