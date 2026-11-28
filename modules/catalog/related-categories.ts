import "server-only";

import { sql } from "drizzle-orm";

import type { db } from "@/db";
import { domainError } from "@/lib/errors";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Una fila por sentido (TECHNICAL-SPEC §11.1). Invariante: una fila recíproca
// siempre tiene la del otro sentido, recíproca también. Una dirigida es solo de
// su categoría. Toda escritura pasa por `saveRelations`, que la mantiene.

export type RequestedRelation = { id: string; reciprocal: boolean };

/**
 * Reemplaza las relacionadas de `categoryId` por `lista`, en ese orden, y
 * ajusta el otro sentido según RF-31. Va dentro de la transacción de quien llama.
 */
export async function saveRelations(
  tx: Tx,
  categoryId: string,
  list: RequestedRelation[],
): Promise<void> {
  if (list.some((r) => r.id === categoryId)) {
    throw domainError("VALIDATION", {
      message: "Una categoría no puede estar relacionada consigo misma.",
    });
  }

  const current = await tx.execute<{ id: string; reciprocal: boolean }>(sql`
    SELECT related_category_id AS id, is_reciprocal AS reciprocal
      FROM category_relations
     WHERE category_id = ${categoryId}`);
  const existing = new Map(current.map((r) => [r.id, r.reciprocal]));
  const requestedIds = new Set(list.map((r) => r.id));

  // Una inactiva no se puede agregar, pero una relación que ya estaba se
  // conserva: al reactivarla vuelve a funcionar (RF-31).
  const added = list.filter((r) => !existing.has(r.id)).map((r) => r.id);
  if (added.length) {
    const [{ valid }] = await tx.execute<{ valid: number }>(sql`
      SELECT count(*)::int AS valid
        FROM categories
       WHERE id IN (${sql.join(
         added.map((id) => sql`${id}`),
         sql`, `,
       )})
         AND is_active`);
    if (valid !== added.length) {
      throw domainError("VALIDATION", {
        message:
          "Una de las categorías elegidas está inactiva o ya no existe. Volvé a abrir la categoría y elegí de nuevo.",
      });
    }
  }

  for (const [id, reciprocal] of existing) {
    if (requestedIds.has(id)) continue;
    await tx.execute(sql`
      DELETE FROM category_relations
       WHERE category_id = ${categoryId} AND related_category_id = ${id}`);
    if (reciprocal) await deleteInverse(tx, categoryId, id);
  }

  for (const [order, { id, reciprocal }] of list.entries()) {
    await tx.execute(sql`
      INSERT INTO category_relations
             (category_id, related_category_id, is_reciprocal, sort_order)
      VALUES (${categoryId}, ${id}, ${reciprocal}, ${order})
      ON CONFLICT (category_id, related_category_id)
      DO UPDATE SET is_reciprocal = EXCLUDED.is_reciprocal,
                    sort_order    = EXCLUDED.sort_order`);

    if (!reciprocal) {
      // Solo si era recíproca: una dirigida de vuelta cargada desde la otra
      // categoría no es de esta y no se toca.
      if (existing.get(id) === true) {
        await deleteInverse(tx, categoryId, id);
      }
      continue;
    }

    // La inversa entra última en la lista de la otra, para no pasarle adelante
    // a las que se eligieron a mano; si ya existía, se queda donde estaba.
    await tx.execute(sql`
      INSERT INTO category_relations
             (category_id, related_category_id, is_reciprocal, sort_order)
      VALUES (${id}, ${categoryId}, true,
              (SELECT COALESCE(max(sort_order) + 1, 0)
                 FROM category_relations WHERE category_id = ${id}))
      ON CONFLICT (category_id, related_category_id)
      DO UPDATE SET is_reciprocal = true`);
  }
}

async function deleteInverse(tx: Tx, categoryId: string, otherId: string) {
  await tx.execute(sql`
    DELETE FROM category_relations
     WHERE category_id = ${otherId} AND related_category_id = ${categoryId}`);
}
