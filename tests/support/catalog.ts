import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { db } from "@/db";

/**
 * La limpieza va por borrado y no por transacción revertida: los tests de
 * concurrencia necesitan dos transacciones reales sobre la misma fila.
 * Borrar el producto se lleva en cascada variantes y movimientos.
 */

const created: { products: string[]; brands: string[]; categories: string[] } =
  { products: [], brands: [], categories: [] };

export type TestVariant = {
  variantId: string;
  productId: string;
};

/**
 * `reservedStock` se escribe directo, sin `reserve()`: armar el escenario con
 * la función que se prueba podría dar verde con una reserva rota.
 */
export async function createVariant(
  stock: { total: number; reserved?: number } = { total: 0 },
): Promise<TestVariant> {
  const productId = await createProduct();

  const [variant] = await db.execute<{ id: string }>(sql`
    INSERT INTO product_variants (product_id, stock_total, reserved_stock)
    VALUES (${productId}, ${stock.total}, ${stock.reserved ?? 0})
    RETURNING id`);

  return { variantId: variant.id, productId };
}

/**
 * Sin variantes: `variant_product_color_key` no deja dos variantes sin color
 * en el mismo producto, y hay tests que insertan la suya a mano.
 */
export async function createProduct(): Promise<string> {
  const suffix = randomUUID().slice(0, 8);

  const [brand] = await db.execute<{ id: string }>(sql`
    INSERT INTO brands (name, slug) VALUES (${`Marca ${suffix}`}, ${`marca-${suffix}`})
    RETURNING id`);
  created.brands.push(brand.id);

  const [category] = await db.execute<{ id: string }>(sql`
    INSERT INTO categories (name, slug) VALUES (${`Rubro ${suffix}`}, ${`rubro-${suffix}`})
    RETURNING id`);
  created.categories.push(category.id);

  const [product] = await db.execute<{ id: string }>(sql`
    INSERT INTO products (name, slug, brand_id, category_id, price)
    VALUES (${`Producto ${suffix}`}, ${`producto-${suffix}`},
            ${brand.id}, ${category.id}, '1000.00')
    RETURNING id`);
  created.products.push(product.id);

  return product.id;
}

export async function counters(
  variantId: string,
): Promise<{ stockTotal: number; reservedStock: number }> {
  const [row] = await db.execute<{
    stockTotal: number;
    reservedStock: number;
  }>(sql`
    SELECT stock_total AS "stockTotal", reserved_stock AS "reservedStock"
      FROM product_variants WHERE id = ${variantId}`);
  return row;
}

export type StockMovementRow = {
  type: string;
  quantity: number;
  stockAfter: number;
  reservedAfter: number;
  orderId: string | null;
  returnId: string | null;
  note: string | null;
};

export async function stockMovements(
  variantId: string,
): Promise<StockMovementRow[]> {
  return [
    ...(await db.execute<StockMovementRow>(sql`
      SELECT type,
             quantity,
             stock_after     AS "stockAfter",
             reserved_after  AS "reservedAfter",
             order_id        AS "orderId",
             return_id       AS "returnId",
             note
        FROM stock_movements
       WHERE variant_id = ${variantId}
       ORDER BY created_at, id`)),
  ];
}

export async function cleanCatalog(): Promise<void> {
  // Primero los productos: referencian marca y categoría con RESTRICT.
  for (const id of created.products.splice(0)) {
    await db.execute(sql`DELETE FROM products WHERE id = ${id}`);
  }
  for (const id of created.brands.splice(0)) {
    await db.execute(sql`DELETE FROM brands WHERE id = ${id}`);
  }
  for (const id of created.categories.splice(0)) {
    await db.execute(sql`DELETE FROM categories WHERE id = ${id}`);
  }
}
