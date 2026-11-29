import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { describe, expect, test } from "vitest";

import {
  readCompleteYourSetup,
  readRecommended,
} from "@/modules/catalog/products/recommended";
import { inRolledBackTransaction, type Tx } from "@/tests/support/transaction";

/**
 * Lo que se prueba es el orden: con los productos correctos en el orden
 * equivocado no hay error, hay un agotado donde había uno con stock.
 *
 * Cada test apaga los destacados de la base dentro de su transacción: el
 * nivel 2 de los complementos son los destacados de todo el catálogo, y la
 * base local tiene los del seed.
 */
/** La variante de un producto de prueba: el carrito guarda variantes. */
async function variantOf(tx: Tx, productId: string): Promise<string> {
  const [f] = await tx.execute<{ id: string }>(sql`
    SELECT id FROM product_variants WHERE product_id = ${productId}`);
  return f.id;
}

const names = (list: { name: string }[]) => list.map((p) => p.name);

async function prepare(tx: Tx) {
  await tx.execute(sql`UPDATE products SET is_featured = false`);
  const suffix = randomUUID().slice(0, 8);
  // `now()` es el mismo en toda la transacción: sin fechas a mano, «más
  // recientes» empataría siempre y decidiría el id, que es al azar.
  let minute = 0;

  const brand = async (name: string) => {
    const [f] = await tx.execute<{ id: string }>(sql`
      INSERT INTO brands (name, slug)
      VALUES (${`${name} ${suffix}`}, ${`${name}-${suffix}`.toLowerCase()})
      RETURNING id`);
    return f.id;
  };

  const category = async (name: string) => {
    const [f] = await tx.execute<{ id: string }>(sql`
      INSERT INTO categories (name, slug)
      VALUES (${`${name} ${suffix}`}, ${`${name}-${suffix}`.toLowerCase()})
      RETURNING id`);
    return f.id;
  };

  const product = async (
    name: string,
    d: {
      category: string;
      brand: string;
      price?: number;
      stock?: number;
      featured?: boolean;
      isActive?: boolean;
    },
  ) => {
    minute += 1;
    const [f] = await tx.execute<{ id: string }>(sql`
      INSERT INTO products (name, slug, brand_id, category_id, price,
                            is_featured, is_active, created_at)
      VALUES (${name}, ${`${name}-${suffix}`.toLowerCase()},
              ${d.brand}, ${d.category}, ${(d.price ?? 1000).toFixed(2)},
              ${d.featured ?? false}, ${d.isActive ?? true},
              now() + make_interval(mins => ${minute}))
      RETURNING id`);
    await tx.execute(sql`
      INSERT INTO product_variants (product_id, stock_total)
      VALUES (${f.id}, ${d.stock ?? 5})`);
    return f.id;
  };

  const relate = async (from: string, to: string[]) => {
    for (const [i, other] of to.entries()) {
      await tx.execute(sql`
        INSERT INTO category_relations
          (category_id, related_category_id, is_reciprocal, sort_order)
        VALUES (${from}, ${other}, false, ${i})`);
    }
  };

  return { brand, category, product, relate };
}

describe("«También te puede interesar»", () => {
  test("las relacionadas en su orden, y después los destacados con stock", () =>
    inRolledBackTransaction(async (tx) => {
      const { brand, category, product, relate } = await prepare(tx);
      const m = await brand("Marca");
      const keyboards = await category("Teclados");
      const pads = await category("Pads");
      const mouses = await category("Mouses");
      const cables = await category("Cables");
      await relate(keyboards, [pads, mouses]);

      const k120 = await product("K120", { category: keyboards, brand: m });
      await product("Mouse", { category: mouses, brand: m });
      await product("Pad", { category: pads, brand: m });
      await product("Cable", { category: cables, brand: m, featured: true });
      // Destacado pero sin stock: el nivel 2 es «destacados CON stock».
      await product("Cable agotado", {
        category: cables,
        brand: m,
        featured: true,
        stock: 0,
      });

      const { complements } = await readRecommended(k120, tx);

      // Pads va antes que Mouses porque así se ordenó la relación (RF-31).
      expect(names(complements.products)).toEqual(["Pad", "Mouse", "Cable"]);
    }));

  test("un agotado de una relacionada sólo entra si no alcanza el cupo", () =>
    inRolledBackTransaction(async (tx) => {
      const { brand, category, product, relate } = await prepare(tx);
      const m = await brand("Marca");
      const keyboards = await category("Teclados");
      const pads = await category("Pads");
      const cables = await category("Cables");
      await relate(keyboards, [pads]);

      const k120 = await product("K120", { category: keyboards, brand: m });
      await product("Pad agotado", { category: pads, brand: m, stock: 0 });
      await product("Cable", { category: cables, brand: m, featured: true });

      const { complements } = await readRecommended(k120, tx);

      expect(names(complements.products)).toEqual(["Cable", "Pad agotado"]);
    }));

  test("nunca el producto actual, un inactivo ni uno de la misma categoría", () =>
    inRolledBackTransaction(async (tx) => {
      const { brand, category, product, relate } = await prepare(tx);
      const m = await brand("Marca");
      const keyboards = await category("Teclados");
      const pads = await category("Pads");
      await relate(keyboards, [pads]);

      const k120 = await product("K120", {
        category: keyboards,
        brand: m,
        featured: true,
      });
      await product("Pad", { category: pads, brand: m });
      await product("Pad inactivo", {
        category: pads,
        brand: m,
        isActive: false,
      });
      // Un destacado del mismo rubro es una alternativa, no un complemento.
      await product("K380", {
        category: keyboards,
        brand: m,
        featured: true,
      });

      const { complements, similar } = await readRecommended(k120, tx);

      expect(names(complements.products)).toEqual(["Pad"]);
      expect(names(similar)).toContain("K380");
    }));

  test("no pasa de cuatro, y sin candidatos queda vacío", () =>
    inRolledBackTransaction(async (tx) => {
      const { brand, category, product, relate } = await prepare(tx);
      const m = await brand("Marca");
      const keyboards = await category("Teclados");
      const pads = await category("Pads");
      const lone = await category("Solo");
      await relate(keyboards, [pads]);

      const k120 = await product("K120", { category: keyboards, brand: m });
      for (let i = 1; i <= 6; i++) {
        await product(`Pad ${i}`, { category: pads, brand: m });
      }
      const loose = await product("Suelto", {
        category: lone,
        brand: await brand("Otra"),
      });

      expect(
        (await readRecommended(k120, tx)).complements.products,
      ).toHaveLength(4);
      expect(await readRecommended(loose, tx)).toEqual({
        complements: { products: [], categories: [] },
        similar: [],
      });
    }));
});

describe("«También te puede interesar», uno de cada relacionada", () => {
  test("por vueltas: el mejor de cada una, y la cuarta de la primera", () =>
    inRolledBackTransaction(async (tx) => {
      const { brand, category, product, relate } = await prepare(tx);
      const m = await brand("Marca");
      const headphones = await category("Auris");
      const mouses = await category("Mouses");
      const micros = await category("Micros");
      const keyboards = await category("Teclados");
      await relate(headphones, [mouses, micros, keyboards]);

      const h350 = await product("H350", { category: headphones, brand: m });
      for (const n of ["A", "B", "C"]) {
        await product(`Mouse ${n}`, { category: mouses, brand: m });
      }
      await product("Micro", { category: micros, brand: m });
      await product("Teclado A", { category: keyboards, brand: m });
      await product("Teclado B", { category: keyboards, brand: m });

      const { complements } = await readRecommended(h350, tx);

      expect(names(complements.products)).toEqual([
        "Mouse C",
        "Micro",
        "Teclado B",
        "Mouse B",
      ]);
      // «Ver todo» lleva a las tres, en el orden de la relación.
      expect(complements.categories.map((c) => c.id)).toEqual([
        mouses,
        micros,
        keyboards,
      ]);
    }));

  test("con más de cuatro, una por relacionada, hasta ocho", () =>
    inRolledBackTransaction(async (tx) => {
      const { brand, category, product, relate } = await prepare(tx);
      const m = await brand("Marca");
      const base = await category("Base");
      const others: string[] = [];
      for (let i = 1; i <= 10; i++) others.push(await category(`Rel ${i}`));

      const six = await product("Con seis", { category: base, brand: m });
      for (const [i, c] of others.entries()) {
        await product(`P${i + 1} uno`, { category: c, brand: m });
        await product(`P${i + 1} dos`, { category: c, brand: m });
      }

      await relate(base, others.slice(0, 6));
      const withSix = (await readRecommended(six, tx)).complements;
      expect(names(withSix.products)).toEqual(
        [1, 2, 3, 4, 5, 6].map((i) => `P${i} dos`),
      );

      // Diez relacionadas: el tope de RF-32 son ocho.
      await tx.execute(
        sql`DELETE FROM category_relations WHERE category_id = ${base}`,
      );
      await relate(base, others);
      const withTen = (await readRecommended(six, tx)).complements;
      expect(withTen.products).toHaveLength(8);
      expect(withTen.categories).toHaveLength(10);
    }));
});

describe("«Productos similares»", () => {
  test("precio parecido, después la categoría, después la marca", () =>
    inRolledBackTransaction(async (tx) => {
      const { brand, category, product } = await prepare(tx);
      const logi = await brand("Logi");
      const other = await brand("Otra");
      const keyboards = await category("Teclados");
      const mouses = await category("Mouses");

      const k120 = await product("K120", {
        category: keyboards,
        brand: logi,
        price: 10000,
      });
      await product("Mouse Logi", { category: mouses, brand: logi });
      await product("Caro", {
        category: keyboards,
        brand: other,
        price: 30000,
      });
      // 7.000 y 13.000 son los bordes del ±30%: entran.
      await product("Borde bajo", {
        category: keyboards,
        brand: other,
        price: 7000,
      });
      await product("Borde alto", {
        category: keyboards,
        brand: other,
        price: 13000,
      });

      const { similar } = await readRecommended(k120, tx);

      // Dentro del nivel, los más nuevos primero.
      expect(names(similar)).toEqual([
        "Borde alto",
        "Borde bajo",
        "Caro",
        "Mouse Logi",
      ]);
    }));

  test("un agotado va al final aunque su nivel sea mejor", () =>
    inRolledBackTransaction(async (tx) => {
      const { brand, category, product } = await prepare(tx);
      const logi = await brand("Logi");
      const keyboards = await category("Teclados");
      const mouses = await category("Mouses");

      const k120 = await product("K120", { category: keyboards, brand: logi });
      await product("K380 agotado", {
        category: keyboards,
        brand: logi,
        stock: 0,
      });
      await product("Mouse Logi", { category: mouses, brand: logi });

      const { similar } = await readRecommended(k120, tx);

      expect(names(similar)).toEqual(["Mouse Logi", "K380 agotado"]);
    }));

  test("lo que ya salió arriba no se repite abajo", () =>
    inRolledBackTransaction(async (tx) => {
      const { brand, category, product, relate } = await prepare(tx);
      const logi = await brand("Logi");
      const keyboards = await category("Teclados");
      const mouses = await category("Mouses");
      await relate(keyboards, [mouses]);

      const k120 = await product("K120", { category: keyboards, brand: logi });
      // Relacionada Y de la misma marca: candidata en los dos bloques.
      await product("Mouse Logi", { category: mouses, brand: logi });

      const { complements, similar } = await readRecommended(k120, tx);

      expect(names(complements.products)).toEqual(["Mouse Logi"]);
      expect(similar).toEqual([]);
    }));
});

describe("«Completá tu setup»", () => {
  test("las relacionadas de todo el carrito, y después los destacados", () =>
    inRolledBackTransaction(async (tx) => {
      const { brand, category, product, relate } = await prepare(tx);
      const m = await brand("Marca");
      const keyboards = await category("Teclados");
      const headphones = await category("Auris");
      const pads = await category("Pads");
      const stands = await category("Soportes");
      const cables = await category("Cables");
      await relate(keyboards, [pads]);
      await relate(headphones, [stands]);

      const k120 = await product("K120", { category: keyboards, brand: m });
      const h350 = await product("H350", { category: headphones, brand: m });
      await product("Soporte", { category: stands, brand: m });
      await product("Pad", { category: pads, brand: m });
      await product("Cable", { category: cables, brand: m, featured: true });

      const setup = await readCompleteYourSetup(
        [await variantOf(tx, k120), await variantOf(tx, h350)],
        tx,
      );

      // Pad y Soporte están las dos primeras en su relación: empatan en
      // prioridad y desempata el más nuevo.
      expect(names(setup.products)).toEqual(["Pad", "Soporte", "Cable"]);
    }));

  test("nada de lo que está en el carrito, ni de sus categorías", () =>
    inRolledBackTransaction(async (tx) => {
      const { brand, category, product, relate } = await prepare(tx);
      const m = await brand("Marca");
      const keyboards = await category("Teclados");
      const mouses = await category("Mouses");
      const pads = await category("Pads");
      await relate(keyboards, [mouses, pads]);

      const k120 = await product("K120", { category: keyboards, brand: m });
      const g203 = await product("G203", { category: mouses, brand: m });
      await product("G502", { category: mouses, brand: m });
      await product("K380", {
        category: keyboards,
        brand: m,
        featured: true,
      });
      await product("Pad", { category: pads, brand: m });

      const setup = await readCompleteYourSetup(
        [await variantOf(tx, k120), await variantOf(tx, g203)],
        tx,
      );

      expect(names(setup.products)).toEqual(["Pad"]);
    }));

  test("las relacionadas se reparten por vueltas, como en la ficha", () =>
    inRolledBackTransaction(async (tx) => {
      const { brand, category, product, relate } = await prepare(tx);
      const m = await brand("Marca");
      const keyboards = await category("Teclados");
      const mouses = await category("Mouses");
      const pads = await category("Pads");
      await relate(keyboards, [mouses, pads]);

      const k120 = await product("K120", { category: keyboards, brand: m });
      for (const n of ["A", "B", "C"]) {
        await product(`Mouse ${n}`, { category: mouses, brand: m });
      }
      await product("Pad", { category: pads, brand: m });

      const setup = await readCompleteYourSetup(
        [await variantOf(tx, k120)],
        tx,
      );

      expect(names(setup.products)).toEqual([
        "Mouse C",
        "Pad",
        "Mouse B",
        "Mouse A",
      ]);
      expect(setup.categories.map((c) => c.id)).toEqual([mouses, pads]);
    }));

  test("con el carrito vacío no hay bloque", async () => {
    expect(await readCompleteYourSetup([])).toEqual({
      products: [],
      categories: [],
    });
  });
});
