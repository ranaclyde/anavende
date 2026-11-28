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
import { limpiar, unProducto } from "@/tests/apoyo/catalogo";

/** Página de categorías — RF-35. */

const sueltas = { productos: [] as string[], categorias: [] as string[] };

afterAll(async () => {
  for (const id of sueltas.productos.splice(0)) {
    await db.execute(sql`DELETE FROM products WHERE id = ${id}`);
  }
  await limpiar();
  for (const id of sueltas.categorias.splice(0)) {
    await db.execute(sql`DELETE FROM categories WHERE id = ${id}`);
  }
});

async function unaCategoria(
  activa: boolean,
): Promise<{ id: string; nombre: string }> {
  const sufijo = randomUUID().slice(0, 8);
  const nombre = `Vacía ${sufijo}`;
  const [fila] = await db.execute<{ id: string }>(sql`
    INSERT INTO categories (name, slug, is_active)
    VALUES (${nombre}, ${`vacia-${sufijo}`}, ${activa})
    RETURNING id`);
  sueltas.categorias.push(fila.id);
  return { id: fila.id, nombre };
}

describe("leerCategoriasDeLaTienda (RF-35)", () => {
  test("cuenta solo los productos activos, y no trae las vacías ni las inactivas", async () => {
    const productoId = await unProducto();
    const [{ categoryId, brandId }] = await db.execute<{
      categoryId: string;
      brandId: string;
    }>(sql`
      SELECT category_id AS "categoryId", brand_id AS "brandId"
        FROM products WHERE id = ${productoId}`);
    await db.execute(
      sql`UPDATE products SET is_active = true WHERE id = ${productoId}`,
    );

    // Uno inactivo en la misma categoría: no se cuenta, porque el catálogo
    // no lo muestra.
    const sufijo = randomUUID().slice(0, 8);
    const [inactivo] = await db.execute<{ id: string }>(sql`
      INSERT INTO products (name, slug, brand_id, category_id, price, is_active)
      VALUES (${`Inactivo ${sufijo}`}, ${`inactivo-${sufijo}`}, ${brandId},
              ${categoryId}, '1000.00', false)
      RETURNING id`);
    sueltas.productos.push(inactivo.id);

    const vacia = await unaCategoria(true);
    const apagada = await unaCategoria(false);

    const categorias = await readShopCategories();
    const conUno = categorias.find((c) => c.id === categoryId);

    expect(conUno?.quantity).toBe(1);
    expect(categorias.some((c) => c.id === vacia.id)).toBe(false);
    expect(categorias.some((c) => c.id === apagada.id)).toBe(false);
  });

  test("vienen ordenadas por nombre sin distinguir acentos ni mayúsculas", async () => {
    // Con un orden por bytes, «É» va después de toda la «e» minúscula. Cada
    // una necesita un producto activo: las vacías no vienen.
    const sufijo = randomUUID().slice(0, 8);
    const ids: string[] = [];
    for (const nombre of [`eco ${sufijo}`, `Ébano ${sufijo}`]) {
      const productoId = await unProducto();
      const [{ categoryId }] = await db.execute<{ categoryId: string }>(sql`
        UPDATE products SET is_active = true WHERE id = ${productoId}
        RETURNING category_id AS "categoryId"`);
      await db.execute(
        sql`UPDATE categories SET name = ${nombre} WHERE id = ${categoryId}`,
      );
      ids.push(categoryId);
    }

    const orden = (await readShopCategories())
      .filter((c) => ids.includes(c.id))
      .map((c) => c.name);
    expect(orden).toEqual([`Ébano ${sufijo}`, `eco ${sufijo}`]);
  });
});

function una(
  nombre: string,
  cantidad: number,
  destacada = false,
): ShopCategory {
  return {
    id: nombre,
    slug: normalizeText(nombre),
    name: nombre,
    quantity: cantidad,
    isFeatured: destacada,
    thumbnailUrl: null,
    imageUrl: null,
  };
}

describe("repartirCategorias (DR §7.6)", () => {
  const categorias = [
    una("Auriculares", 14, true),
    una("Cables", 6),
    una("Micrófonos", 0, true),
    una("Teclados", 9, true),
  ];

  test("sin búsqueda: destacadas con productos arriba, y también en la lista", () => {
    const r = splitCategories(categorias, "", 7);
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
    expect(splitCategories(categorias, "", 1).featured).toHaveLength(1);
  });

  test("busca sin acentos ni mayúsculas, y mientras busca no hay destacadas", () => {
    const r = splitCategories(categorias, "  AURÍCU ", 7);
    expect(r.featured).toEqual([]);
    expect(r.withProducts.map((c) => c.name)).toEqual(["Auriculares"]);
    expect(r.searching).toBe(true);

    expect(splitCategories(categorias, "microfono", 7).total).toBe(0);
  });

  test("una búsqueda sin resultados da total cero", () => {
    const r = splitCategories(categorias, "sillas", 7);
    expect(r.total).toBe(0);
    expect(r.withProducts).toEqual([]);
  });

  test("solo espacios no es buscar", () => {
    expect(splitCategories(categorias, "   ", 7).searching).toBe(false);
  });
});

describe("cantidadDeProductos", () => {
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
    const enlace = whatsappLink(
      "+5492920408825",
      noResultsMessage("micrófono"),
    );
    expect(enlace.startsWith("https://wa.me/5492920408825?text=")).toBe(true);
    expect(decodeURIComponent(enlace.split("text=")[1])).toBe(
      noResultsMessage("micrófono"),
    );
    expect(enlace).not.toMatch(/[«»¿ ]/);
  });
});
