import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { ZERO, type Money } from "@/lib/money";

// Sin RLS, el filtro por `carts.user_id` es la única barrera (§13.8).

export type CartItemStatus = "vigente" | "sin-stock" | "no-disponible";

export type CartItem = {
  variantId: string;
  slug: string;
  name: string;
  brand: string;
  colorName: string | null;
  /** Para volver a la ficha en el color que se agregó. */
  colorSlug: string | null;
  /** Vigentes (RN-09): el carrito guarda cantidades, nunca precios. */
  price: Money;
  discount: Money;
  finalPrice: Money;
  quantity: number;
  /** `precio final × cantidad`, calculado en la base (§7.1). */
  subtotal: Money;
  /** `stock_total − reserved_stock`. Puede ser negativo (RF-24). */
  available: number;
  /** `sin-stock` y `no-disponible` quedan en el carrito, fuera del total. */
  status: CartItemStatus;
  /** La primera foto de la variante, o de la que le presta las suyas (§9.5). */
  imageKey: string | null;
};

export type Cart = {
  items: CartItem[];
  /** Solo suma lo vigente: lo que no se va a poder pedir no entra. */
  total: Money;
  /** Unidades vigentes, no renglones: dos del mismo teclado son dos. */
  units: number;
};

/**
 * Una sola consulta, con el total como función de ventana: dos lecturas
 * podrían ver carritos distintos y el total no sería la suma de lo listado.
 */
export async function readCart(userId: string): Promise<Cart> {
  const rows = [
    ...(await db.execute<CartItem & { total: Money }>(sql`
      SELECT ci.variant_id         AS "variantId",
             p.slug,
             p.name                AS name,
             b.name                AS brand,
             co.name               AS "colorName",
             co.slug               AS "colorSlug",
             p.price               AS price,
             p.discount            AS discount,
             p.final_price         AS "finalPrice",
             ci.quantity           AS quantity,
             (p.final_price * ci.quantity)::numeric(12, 2) AS subtotal,
             (coalesce(
               sum(p.final_price * ci.quantity) FILTER (
                 WHERE v.is_active AND p.is_active
                   AND v.stock_total - v.reserved_stock > 0
               ) OVER (),
               0))::numeric(12, 2) AS total,
             (v.stock_total - v.reserved_stock)::int AS available,
             CASE
               WHEN NOT (v.is_active AND p.is_active)   THEN 'no-disponible'
               WHEN v.stock_total - v.reserved_stock <= 0 THEN 'sin-stock'
               ELSE 'vigente'
             END AS status,
             img.storage_key       AS "imageKey"
        FROM carts c
        JOIN cart_items ci      ON ci.cart_id = c.id
        JOIN product_variants v ON v.id = ci.variant_id
        JOIN products p         ON p.id = v.product_id
        JOIN brands b           ON b.id = p.brand_id
        LEFT JOIN variant_colors co ON co.variant_id = v.id
        LEFT JOIN LATERAL (
          SELECT i.storage_key
            FROM variant_images i
           WHERE i.variant_id = coalesce(v.images_source_id, v.id)
           ORDER BY i.sort_order
           LIMIT 1
        ) img ON true
       WHERE c.user_id = ${userId}
       ORDER BY ci.added_at, ci.id`)),
  ];

  return {
    items: rows.map((f) => ({
      variantId: f.variantId,
      slug: f.slug,
      name: f.name,
      brand: f.brand,
      colorName: f.colorName,
      colorSlug: f.colorSlug,
      price: f.price,
      discount: f.discount,
      finalPrice: f.finalPrice,
      quantity: f.quantity,
      subtotal: f.subtotal,
      available: f.available,
      status: f.status,
      imageKey: f.imageKey,
    })),
    total: rows[0]?.total ?? ZERO,
    units: rows.reduce(
      (n, f) => (f.status === "vigente" ? n + f.quantity : n),
      0,
    ),
  };
}

/**
 * Cuenta lo mismo que el resumen del carrito. El `least` no sobra: el
 * encabezado se arma a la vez que la página, y esto puede correr antes de que
 * `reviewCart` baje una cantidad al stock que queda.
 */
export async function countUnits(userId: string): Promise<number> {
  const [row] = await db.execute<{ n: number }>(sql`
    SELECT coalesce(
             sum(least(ci.quantity, v.stock_total - v.reserved_stock)),
             0)::int AS n
      FROM cart_items ci
      JOIN carts c            ON c.id = ci.cart_id
      JOIN product_variants v ON v.id = ci.variant_id
      JOIN products p         ON p.id = v.product_id
     WHERE c.user_id = ${userId}
       AND v.is_active AND p.is_active
       AND v.stock_total - v.reserved_stock > 0`);
  return row.n;
}
