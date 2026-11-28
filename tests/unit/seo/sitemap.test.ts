import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, test } from "vitest";

import { db } from "@/db";
import { sitemapProducts } from "@/modules/catalog/products/sitemap";

/**
 * Contra Postgres de verdad: un `WHERE is_active` que falte no rompe nada,
 * publica direcciones que devuelven 404. Acotado a lo que crea este archivo,
 * porque la base de desarrollo tiene el catálogo sembrado.
 */

const T = `zzmapa${randomUUID().slice(0, 8)}`;
const created = {
  products: [] as string[],
  brands: [] as string[],
  categories: [] as string[],
};

async function createProduct(name: string, isActive: boolean): Promise<string> {
  const [brand] = await db.execute<{ id: string }>(sql`
    INSERT INTO brands (name, slug)
    VALUES (${`Marca ${name} ${T}`}, ${`marca-${name}-${T}`})
    RETURNING id`);
  created.brands.push(brand.id);

  const [category] = await db.execute<{ id: string }>(sql`
    INSERT INTO categories (name, slug)
    VALUES (${`Cat ${name} ${T}`}, ${`cat-${name}-${T}`})
    RETURNING id`);
  created.categories.push(category.id);

  const [product] = await db.execute<{ id: string }>(sql`
    INSERT INTO products (name, slug, brand_id, category_id, price, is_active)
    VALUES (${`Producto ${name}`}, ${`${name}-${T}`}, ${brand.id},
            ${category.id}, '1000.00', ${isActive})
    RETURNING id`);
  created.products.push(product.id);

  return product.id;
}

beforeAll(async () => {
  await createProduct("activo", true);
  await createProduct("inactivo", false);
});

afterAll(async () => {
  // De a uno y en este orden: los productos referencian marca y categoría con
  // RESTRICT, así que primero se van ellos.
  for (const id of created.products) {
    await db.execute(sql`DELETE FROM products WHERE id = ${id}`);
  }
  for (const id of created.brands) {
    await db.execute(sql`DELETE FROM brands WHERE id = ${id}`);
  }
  for (const id of created.categories) {
    await db.execute(sql`DELETE FROM categories WHERE id = ${id}`);
  }
});

test("el activo entra al mapa y el desactivado no", async () => {
  const slugs = (await sitemapProducts())
    .map((p) => p.slug)
    .filter((s) => s.endsWith(T));

  // RN-05: la ficha de un producto desactivado devuelve 404.
  expect(slugs).toEqual([`activo-${T}`]);
});

test("la fecha sale en el formato que pide `lastmod`, no como la escribe Postgres", async () => {
  const row = (await sitemapProducts()).find((p) => p.slug === `activo-${T}`);

  // Postgres devuelve `2026-09-22 23:16:33.078552+00` (con espacio y sin `T`)
  // y Next lo escribe tal cual: un `<lastmod>` así lo descartan los buscadores.
  expect(row?.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);

  // Y es la fecha de verdad, no una cadena cualquiera con la forma correcta.
  expect(Date.now() - Date.parse(row?.updatedAt ?? "")).toBeLessThan(60_000);
});

test("lo más nuevo va primero: es de donde sale el `lastmod` de la home", async () => {
  const dates = (await sitemapProducts()).map((p) => Date.parse(p.updatedAt));
  expect(dates).toEqual([...dates].sort((a, b) => b - a));
});
