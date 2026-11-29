import { sql } from "drizzle-orm";
import { describe, expect, test } from "vitest";

import {
  inRolledBackTransaction,
  rejects,
  type Tx,
} from "@/tests/support/transaction";

/**
 * Las consultas que sostienen RF-18 y RN-11b, no las Server Actions: si el
 * conteo de uso está mal, la regla que decide si una marca se puede
 * desactivar está mal.
 */
type Usage = { active: number; total: number };

async function brandUsage(tx: Tx, id: string): Promise<Usage> {
  const [f] = await tx.execute<Usage>(sql`
    SELECT count(*) FILTER (WHERE is_active)::int AS active,
           count(*)::int AS total
      FROM (SELECT is_active FROM products WHERE brand_id = ${id}) AS usos`);
  return f;
}

async function colorUsage(tx: Tx, id: string): Promise<Usage> {
  const [f] = await tx.execute<Usage>(sql`
    SELECT count(*) FILTER (WHERE is_active)::int AS active,
           count(*)::int AS total
      FROM (SELECT DISTINCT p.id, p.is_active
              FROM product_variants v
              JOIN products p ON p.id = v.product_id
             WHERE v.color_id = ${id}) AS usos`);
  return f;
}

async function buildCatalog(tx: Tx) {
  const [brand] = await tx.execute<{ id: string }>(sql`
    INSERT INTO brands (name, slug) VALUES ('Probando Marca', 'probando-marca')
    RETURNING id`);
  const [category] = await tx.execute<{ id: string }>(sql`
    INSERT INTO categories (name, slug) VALUES ('Probando Cat', 'probando-cat')
    RETURNING id`);
  const [color] = await tx.execute<{ id: string }>(sql`
    INSERT INTO colors (name, slug, hex_code)
    VALUES ('Probando Color', 'probando-color', '#112233') RETURNING id`);
  return { brand: brand.id, category: category.id, color: color.id };
}

async function createProduct(tx: Tx, brand: string, category: string) {
  const [p] = await tx.execute<{ id: string }>(sql`
    INSERT INTO products (name, slug, brand_id, category_id, price)
    VALUES ('Producto de prueba', 'producto-de-prueba', ${brand}, ${category}, 1000)
    RETURNING id`);
  return p.id;
}

describe("el uso de una marca (RN-11b)", () => {
  test("recién creada no la usa nadie", async () => {
    await inRolledBackTransaction(async (tx) => {
      const { brand } = await buildCatalog(tx);
      expect(await brandUsage(tx, brand)).toMatchObject({ total: 0 });
    });
  });

  test("con un producto activo cuenta 1 activo, y la base no deja borrarla", async () => {
    await inRolledBackTransaction(async (tx) => {
      const { brand, category } = await buildCatalog(tx);
      await createProduct(tx, brand, category);

      expect(await brandUsage(tx, brand)).toEqual({ active: 1, total: 1 });

      // La base tiene que impedirlo aunque la aplicación ya lo rechace: la
      // pantalla es la primera defensa, no la última.
      await rejects(
        tx,
        (sp) => sp.execute(sql`DELETE FROM brands WHERE id = ${brand}`),
        /foreign key constraint/i,
      );
    });
  });

  test("con el producto desactivado se puede desactivar la marca, no borrarla", async () => {
    await inRolledBackTransaction(async (tx) => {
      const { brand, category } = await buildCatalog(tx);
      const product = await createProduct(tx, brand, category);

      await tx.execute(
        sql`UPDATE products SET is_active = false WHERE id = ${product}`,
      );

      // activos=0 habilita desactivar la marca; total=1 sigue impidiendo
      // borrarla.
      expect(await brandUsage(tx, brand)).toEqual({ active: 0, total: 1 });
    });
  });
});

describe("el uso de un color viaja por las variantes", () => {
  test("sigue el estado del producto al que cuelga", async () => {
    await inRolledBackTransaction(async (tx) => {
      const { brand, category, color } = await buildCatalog(tx);
      const product = await createProduct(tx, brand, category);

      await tx.execute(
        sql`UPDATE products SET is_active = false WHERE id = ${product}`,
      );
      await tx.execute(sql`
        INSERT INTO product_variants (product_id, color_id)
        VALUES (${product}, ${color})`);

      expect(await colorUsage(tx, color)).toEqual({ active: 0, total: 1 });

      await tx.execute(
        sql`UPDATE products SET is_active = true WHERE id = ${product}`,
      );
      expect(await colorUsage(tx, color)).toMatchObject({ active: 1 });
    });
  });
});

describe("unicidad del nombre", () => {
  test("es única sin distinguir mayúsculas", async () => {
    await inRolledBackTransaction(async (tx) => {
      await buildCatalog(tx);
      await rejects(
        tx,
        (sp) =>
          sp.execute(sql`
            INSERT INTO brands (name, slug) VALUES ('PROBANDO MARCA', 'otro-slug')`),
        /duplicate key|unique constraint/i,
      );
    });
  });
});

describe("categorías destacadas (RF-18)", () => {
  test("una categoría nueva NO nace destacada", async () => {
    await inRolledBackTransaction(async (tx) => {
      const { category } = await buildCatalog(tx);
      const [f] = await tx.execute<{ featured: boolean }>(sql`
        SELECT is_featured AS featured FROM categories WHERE id = ${category}`);
      expect(f.featured).toBe(false);
    });
  });

  test("destacada e inactiva conviven: destacar no publica", async () => {
    await inRolledBackTransaction(async (tx) => {
      const { category } = await buildCatalog(tx);

      await tx.execute(sql`
        UPDATE categories SET is_featured = true, is_active = false
         WHERE id = ${category}`);

      // `is_active` es la única verdad sobre la visibilidad: destacar no
      // puede publicar una categoría a medio armar.
      const [f] = await tx.execute<{
        featured: boolean;
        isActive: boolean;
      }>(sql`
        SELECT is_featured AS featured, is_active AS "isActive"
          FROM categories WHERE id = ${category}`);
      expect(f).toEqual({ featured: true, isActive: false });
    });
  });

  test("orden público: destacadas primero, y entre ellas por nombre", async () => {
    await inRolledBackTransaction(async (tx) => {
      const { category } = await buildCatalog(tx);
      await tx.execute(
        sql`UPDATE categories SET is_featured = true WHERE id = ${category}`,
      );

      // Nombres que contradicen el orden alfabético a propósito, para que no
      // salga bien de casualidad.
      await tx.execute(sql`
        INSERT INTO categories (name, slug, is_featured) VALUES
          ('Zzz Ultima', 'zzz-ultima', true),
          ('Aaa Primera', 'aaa-primera', false)`);

      const order = await tx.execute<{ name: string }>(sql`
        SELECT name FROM categories
         WHERE is_active AND slug IN ('probando-cat', 'zzz-ultima', 'aaa-primera')
         ORDER BY is_featured DESC, immutable_unaccent(lower(name))`);

      expect(order.map((f) => f.name)).toEqual([
        "Probando Cat",
        "Zzz Ultima",
        "Aaa Primera",
      ]);
    });
  });
});

describe("el listado de marcas", () => {
  test("trae los conteos separados, y como números", async () => {
    await inRolledBackTransaction(async (tx) => {
      const { brand, category } = await buildCatalog(tx);
      await createProduct(tx, brand, category);

      const listing = await tx.execute<{
        id: string;
        active: number;
        inactive: number;
      }>(sql`
        SELECT b.id,
               count(p.id) FILTER (WHERE p.is_active)::int     AS active,
               count(p.id) FILTER (WHERE NOT p.is_active)::int AS inactive
          FROM brands b
          LEFT JOIN products p ON p.brand_id = b.id
         GROUP BY b.id
         ORDER BY immutable_unaccent(lower(b.name))`);

      expect(listing.find((f) => f.id === brand)).toMatchObject({
        active: 1,
        inactive: 0,
      });

      // Sin el `::int`, `count()` llega como `bigint` y el driver lo entrega
      // como texto: "1" + "2" = "12" sin que nada falle.
      expect(listing.every((f) => typeof f.active === "number")).toBe(true);
    });
  });
});
