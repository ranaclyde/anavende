import "server-only";

import { sql } from "drizzle-orm";
import { cookies } from "next/headers";

import { db } from "@/db";
import type { ProductoEnTarjeta } from "@/components/shop/tarjeta-producto";
import {
  toCard,
  CARD_COLUMNS,
  CARD_JOINS,
  type CardRow,
} from "@/modules/catalog/products/shop";
import {
  RECENTLY_VIEWED_COOKIE,
  readIds,
} from "@/modules/catalog/products/recently-viewed-cookie";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Con menos de dos, el bloque no se muestra (RF-33). */
export const MIN_RECENTLY_VIEWED = 2;

/**
 * En el orden de la lista. Los inactivos se descartan acá y no de la cookie:
 * si la vendedora reactiva el producto, vuelve a aparecer.
 */
export async function recentlyViewedCards(
  ids: readonly string[],
  exclude: string | null = null,
  executor: Tx | typeof db = db,
): Promise<ProductoEnTarjeta[]> {
  const list = ids.filter((id) => id !== exclude);
  if (list.length < MIN_RECENTLY_VIEWED) return [];

  const idArray = sql`ARRAY[${sql.join(
    list.map((id) => sql`${id}::uuid`),
    sql`, `,
  )}]`;

  const rows = await executor.execute<CardRow>(sql`
    SELECT ${CARD_COLUMNS}
      FROM products p
      JOIN brands b ON b.id = p.brand_id
      ${CARD_JOINS}
     WHERE p.is_active
       AND p.id = ANY(${idArray})
     ORDER BY array_position(${idArray}, p.id)`);

  return rows.length < MIN_RECENTLY_VIEWED ? [] : rows.map(toCard);
}

export async function readRecentlyViewed(
  exclude: string | null = null,
): Promise<ProductoEnTarjeta[]> {
  const cookieStore = await cookies();
  return recentlyViewedCards(
    readIds(cookieStore.get(RECENTLY_VIEWED_COOKIE)?.value),
    exclude,
  );
}
