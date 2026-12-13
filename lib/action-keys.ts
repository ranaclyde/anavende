import "server-only";

import { sql } from "drizzle-orm";

import type { Transaction } from "@/modules/stock/operations";

/**
 * Toma la clave dentro de la transacción de la acción (TS §8.5). `false`:
 * otra transacción con esa clave ya se confirmó, y la acción no se repite.
 * `ON CONFLICT` no aborta la transacción, así que no hace falta releer
 * afuera; si la transacción se deshace, la clave no queda.
 */
export async function claimActionKey(
  tx: Transaction,
  key: string,
  action: string,
): Promise<boolean> {
  const rows = await tx.execute<{ key: string }>(sql`
    INSERT INTO action_keys (key, action) VALUES (${key}, ${action})
    ON CONFLICT (key) DO NOTHING
    RETURNING key`);
  return rows.length > 0;
}
