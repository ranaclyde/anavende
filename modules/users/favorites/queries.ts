import "server-only";

import { sql } from "drizzle-orm";
import { cache } from "react";

import { db } from "@/db";
import type { ProductoEnTarjeta } from "@/components/shop/tarjeta-producto";
import { PAGE_SIZE } from "@/modules/catalog/products/shop-filters";
import {
  toCard,
  CARD_COLUMNS,
  CARD_JOINS,
  type CardRow,
} from "@/modules/catalog/products/shop";

// Todas filtran por `favorites.user_id` con el id de la sesión.

/**
 * Todos y no solo los de la página, para correr en paralelo con el catálogo.
 * Con `cache()`: dos componentes de la ficha la piden en el mismo pedido.
 */
export const favoriteIds = cache(async function favoriteIds(
  userId: string,
): Promise<string[]> {
  const rows = await db.execute<{ productId: string }>(sql`
    SELECT product_id AS "productId" FROM favorites WHERE user_id = ${userId}`);
  return rows.map((f) => f.productId);
});

export async function isFavorite(
  userId: string,
  productId: string,
): Promise<boolean> {
  const [row] = await db.execute<{ is: boolean }>(sql`
    SELECT EXISTS (
      SELECT 1 FROM favorites
       WHERE user_id = ${userId} AND product_id = ${productId}
    ) AS "is"`);
  return row.is;
}

export type Favorite = ProductoEnTarjeta & {
  /** `false`: «No disponible» y sin enlace, la ficha sería un 404. */
  isActive: boolean;
};

/**
 * El conteo va aparte y no como función de ventana: con una página pasada del
 * final, la ventana no devolvería ninguna fila de donde leerlo.
 */
export async function readFavorites(
  userId: string,
  { page = 1, perPage = PAGE_SIZE }: { page?: number; perPage?: number } = {},
): Promise<{ favorites: Favorite[]; total: number }> {
  const [rows, [countRow]] = await Promise.all([
    db.execute<CardRow & { isActive: boolean }>(sql`
      SELECT ${CARD_COLUMNS},
             p.is_active AS "isActive"
        FROM favorites f
        JOIN products p ON p.id = f.product_id
        JOIN brands b   ON b.id = p.brand_id
        ${CARD_JOINS}
       WHERE f.user_id = ${userId}
       ORDER BY f.created_at DESC, p.id
       LIMIT ${perPage} OFFSET ${(page - 1) * perPage}`),

    db.execute<{ n: number }>(sql`
      SELECT count(*)::int AS n FROM favorites WHERE user_id = ${userId}`),
  ]);

  return {
    favorites: rows.map((f) => ({ ...toCard(f), isActive: f.isActive })),
    total: countRow.n,
  };
}
