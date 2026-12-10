"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db";
import { products } from "@/db/schema/catalog";
import { action } from "@/lib/action";
import { domainError } from "@/lib/errors";
import { slugify } from "@/lib/slug";
import { deleteFiles, productKeys } from "@/modules/media/upload";
import {
  productFeaturedInput,
  productStatusInput,
  productIdInput,
} from "@/modules/catalog/products/schemas";
import {
  createProductInput,
  editProductInput,
} from "@/modules/catalog/products/schemas.server";

// RN-11b en este sentido (no activar un producto con marca, categoría o color
// inactivos) más el otro en `modules/catalog/actions.ts` sostienen que
// `products.is_active` sea la única verdad sobre la visibilidad: las consultas
// públicas no miran el estado de la marca ni de la categoría.

function revalidateProducts() {
  revalidatePath("/admin/productos", "layout");
}

/**
 * Drizzle envuelve el 23505 de Postgres en `cause`. Devuelve el índice que
 * chocó, o `null` si no fue un duplicado.
 */
function duplicateIndex(e: unknown): string | null {
  let current: unknown = e;
  for (let i = 0; i < 5 && current; i++) {
    if (
      typeof current === "object" &&
      "code" in current &&
      (current as { code?: unknown }).code === "23505"
    ) {
      const index = (current as { constraint_name?: unknown }).constraint_name;
      return typeof index === "string" ? index : "";
    }
    current = (current as { cause?: unknown }).cause;
  }
  return null;
}

/** El slug sale del nombre, así que su choque se informa sobre el nombre. */
function throwIfDuplicate(e: unknown): never {
  const index = duplicateIndex(e);
  // El SKU es único dentro de la marca.
  if (index === "products_sku_key") {
    throw domainError("VALIDATION", {
      message: "Ya hay un producto de esa marca con ese SKU.",
      fields: {
        properties: {
          sku: { errors: ["Ya hay un producto de esa marca con ese SKU."] },
        },
      },
    });
  }
  if (index !== null) {
    throw domainError("VALIDATION", {
      message: "Ya hay un producto con ese nombre.",
      fields: {
        properties: {
          name: {
            errors: [
              "Ya hay un producto con ese nombre. Agregale el modelo o la marca para distinguirlos.",
            ],
          },
        },
      },
    });
  }
  throw e;
}

/** Con los ids que se van a guardar: al editar, la marca puede estar cambiando. */
async function checkRn11b(
  brandId: string,
  categoryId: string,
  isActive: boolean,
) {
  if (!isActive) return;

  const [row] = await db.execute<{ brand: boolean; category: boolean }>(sql`
    SELECT (SELECT NOT is_active FROM brands     WHERE id = ${brandId})    AS brand,
           (SELECT NOT is_active FROM categories WHERE id = ${categoryId}) AS category
  `);

  // `null` = no existe.
  if (row?.brand === null || row?.category === null) {
    throw domainError("NOT_FOUND", {
      message:
        "La marca o la categoría que elegiste ya no existen. Actualizá la página.",
    });
  }

  if (row.brand || row.category) {
    const label =
      row.brand && row.category
        ? "La marca y la categoría están"
        : row.brand
          ? "La marca está"
          : "La categoría está";
    throw domainError("ENTITY_IN_USE", {
      message: `${label} inactiva, así que el producto no puede estar activo. Activala primero, o guardá el producto como inactivo.`,
    });
  }
}

/** RN-11b para colores. Al crear no hace falta: todavía no hay variantes. */
async function checkVariantColors(productId: string, isActive: boolean) {
  if (!isActive) return;

  const [row] = await db.execute<{ n: number }>(sql`
    SELECT count(*)::int AS n
      FROM product_variants v
      JOIN variant_colors c ON c.variant_id = v.id
     WHERE v.product_id = ${productId} AND v.is_active AND NOT c.is_active`);

  if ((row?.n ?? 0) > 0) {
    throw domainError("ENTITY_IN_USE", {
      message: `${row.n === 1 ? "Hay un color inactivo" : `Hay ${row.n} colores inactivos`} en las variantes activas de este producto, así que no puede estar activo. Activá ${row.n === 1 ? "ese color" : "esos colores"}, o desactivá esas variantes.`,
    });
  }
}

export const createProduct = action
  .input(createProductInput)
  .auth("admin")
  .handler(async ({ input }) => {
    await checkRn11b(input.brandId, input.categoryId, input.isActive);

    try {
      const [row] = await db
        .insert(products)
        .values({ ...input, slug: slugify(input.name) })
        .returning({ id: products.id });
      revalidateProducts();
      return { id: row.id };
    } catch (e) {
      throwIfDuplicate(e);
    }
  });

export const editProduct = action
  .input(editProductInput)
  .auth("admin")
  .handler(async ({ input }) => {
    const { id, ...fields } = input;
    await checkRn11b(fields.brandId, fields.categoryId, fields.isActive);
    await checkVariantColors(id, fields.isActive);

    try {
      // El slug no se toca a propósito: rompería enlaces ya compartidos.
      const rows = await db
        .update(products)
        .set({ ...fields, updatedAt: new Date() })
        .where(eq(products.id, id))
        .returning({ id: products.id });

      if (!rows.length) throw domainError("NOT_FOUND");
      revalidateProducts();
      return { id };
    } catch (e) {
      throwIfDuplicate(e);
    }
  });

export const setProductActive = action
  .input(productStatusInput)
  .auth("admin")
  .handler(async ({ input }) => {
    const [current] = await db.execute<{
      brandId: string;
      categoryId: string;
    }>(sql`
      SELECT brand_id AS "brandId", category_id AS "categoryId"
        FROM products WHERE id = ${input.id}`);

    if (!current) throw domainError("NOT_FOUND");

    await checkRn11b(current.brandId, current.categoryId, input.isActive);
    await checkVariantColors(input.id, input.isActive);

    await db
      .update(products)
      .set({ isActive: input.isActive, updatedAt: new Date() })
      .where(eq(products.id, input.id));

    revalidateProducts();
    return { id: input.id, isActive: input.isActive };
  });

// Destacar no publica (RF-15): destacar un producto inactivo no se rechaza.

export const setProductFeatured = action
  .input(productFeaturedInput)
  .auth("admin")
  .handler(async ({ input }) => {
    const rows = await db
      .update(products)
      .set({ isFeatured: input.isFeatured, updatedAt: new Date() })
      .where(eq(products.id, input.id))
      .returning({ id: products.id });

    if (!rows.length) throw domainError("NOT_FOUND");

    revalidateProducts();
    return { id: input.id, isFeatured: input.isFeatured };
  });

export const deleteProduct = action
  .input(productIdInput)
  .auth("admin")
  .handler(async ({ input }) => {
    // Con órdenes o carritos se desactiva en vez de borrar (RN-11). La base no
    // lo impediría: `order_items` es `ON DELETE SET NULL` y `cart_items` cae
    // en cascada, y en los dos casos se pierde el enlace al producto.
    const [usage] = await db.execute<{ orders: number; carts: number }>(sql`
      SELECT (SELECT count(DISTINCT oi.order_id)
                FROM order_items oi
                JOIN product_variants v ON v.id = oi.variant_id
               WHERE v.product_id = ${input.id})::int AS orders,
             (SELECT count(DISTINCT ci.cart_id)
                FROM cart_items ci
                JOIN product_variants v ON v.id = ci.variant_id
               WHERE v.product_id = ${input.id})::int AS carts`);

    if (usage.orders > 0 || usage.carts > 0) {
      const rows = await db
        .update(products)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(products.id, input.id))
        .returning({ id: products.id });

      if (!rows.length) throw domainError("NOT_FOUND");

      revalidateProducts();
      // No es un error: la vista cuenta que se desactivó.
      return {
        id: input.id,
        result: "desactivado" as const,
        orders: usage.orders,
        carts: usage.carts,
      };
    }

    // Antes del DELETE: la cascada borra `variant_images`, la única referencia
    // a los archivos en Storage.
    const files = await productKeys(input.id);

    const rows = await db
      .delete(products)
      .where(eq(products.id, input.id))
      .returning({ id: products.id });

    if (!rows.length) throw domainError("NOT_FOUND");

    // Después del DELETE y sin fallar hacia afuera: el producto ya se borró.
    if (files.length) await deleteFiles(files);

    revalidateProducts();
    return {
      id: input.id,
      result: "borrado" as const,
      orders: 0,
      carts: 0,
    };
  });
