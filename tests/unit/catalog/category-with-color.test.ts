import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { db } from "@/db";
import {
  colorSoldCategory,
  MIN_WITH_COLOR,
} from "@/modules/catalog/variants/queries";

/**
 * El aviso de «Único» avisa si la mayoría de los demás productos activos de la
 * categoría tiene color, y son al menos `MIN_WITH_COLOR`.
 */

const T = `zzu${randomUUID().slice(0, 8)}`;
const created = { products: [] as string[], categories: [] as string[] };
let brand: string;
let color: string;

beforeAll(async () => {
  const [b] = await db.execute<{ id: string }>(sql`
    INSERT INTO brands (name, slug) VALUES (${`Marca ${T}`}, ${`marca-${T}`})
    RETURNING id`);
  brand = b.id;
  const [c] = await db.execute<{ id: string }>(sql`
    INSERT INTO colors (name, slug, hex_code)
    VALUES (${`Negro ${T}`}, ${`negro-${T}`}, '#111111') RETURNING id`);
  color = c.id;
});

afterAll(async () => {
  for (const id of created.products) {
    await db.execute(sql`DELETE FROM products WHERE id = ${id}`);
  }
  for (const id of created.categories) {
    await db.execute(sql`DELETE FROM categories WHERE id = ${id}`);
  }
  await db.execute(sql`DELETE FROM brands WHERE id = ${brand}`);
  await db.execute(sql`DELETE FROM colors WHERE id = ${color}`);
});

async function createCategory(): Promise<string> {
  const n = created.categories.length;
  const [row] = await db.execute<{ id: string }>(sql`
    INSERT INTO categories (name, slug)
    VALUES (${`Rubro ${n} ${T}`}, ${`rubro-${n}-${T}`}) RETURNING id`);
  created.categories.push(row.id);
  return row.id;
}

/** Un producto activo con una variante, con color o «Único». */
async function createProduct(category: string, withColor: boolean) {
  const n = created.products.length;
  const [row] = await db.execute<{ id: string }>(sql`
    INSERT INTO products (name, slug, brand_id, category_id, price, is_active)
    VALUES (${`P ${n} ${T}`}, ${`p-${n}-${T}`}, ${brand}, ${category},
            '1000.00', true)
    RETURNING id`);
  created.products.push(row.id);
  await db.execute(sql`
    INSERT INTO product_variants (product_id, color_id, stock_total)
    VALUES (${row.id}, ${withColor ? color : null}, 1)`);
  return row.id;
}

describe("la categoría que se vende por color", () => {
  test("con la mayoría con color, avisa", async () => {
    const cat = await createCategory();
    for (let i = 0; i < MIN_WITH_COLOR; i++) await createProduct(cat, true);
    const single = await createProduct(cat, false);
    expect(await colorSoldCategory(single)).toBe(`Rubro 0 ${T}`);
  });

  test("con la mayoría «Único», como unas memorias RAM, no", async () => {
    const cat = await createCategory();
    for (let i = 0; i < MIN_WITH_COLOR; i++) await createProduct(cat, true);
    for (let i = 0; i < MIN_WITH_COLOR + 1; i++)
      await createProduct(cat, false);
    const single = await createProduct(cat, false);
    expect(await colorSoldCategory(single)).toBeNull();
  });

  test("con pocos productos todavía, no: no hay con qué comparar", async () => {
    const cat = await createCategory();
    for (let i = 0; i < MIN_WITH_COLOR - 1; i++) await createProduct(cat, true);
    const single = await createProduct(cat, false);
    expect(await colorSoldCategory(single)).toBeNull();
  });

  test("un producto que no existe, tampoco", async () => {
    expect(await colorSoldCategory(randomUUID())).toBeNull();
  });
});
