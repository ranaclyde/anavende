import "server-only";

import { sql } from "drizzle-orm";
import { cache } from "react";

import { db } from "@/db";
import type { LegalSlug } from "@/modules/content/legal-pages";

export type LegalText = {
  slug: LegalSlug;
  title: string;
  content: string;
  updatedAt: Date;
};

/**
 * Con `cache` porque la página la lee para los metadatos y para el cuerpo.
 * `null` si falta la fila (la crea una migración): la página da 404.
 */
export const readLegalText = cache(
  async (slug: LegalSlug): Promise<LegalText | null> => {
    const [row] = await db.execute<LegalText>(sql`
      SELECT slug,
             title      AS title,
             content    AS content,
             updated_at AS "updatedAt"
        FROM legal_pages
       WHERE slug = ${slug}`);

    return row ? { ...row, updatedAt: new Date(row.updatedAt) } : null;
  },
);

/**
 * UPSERT y no UPDATE: si la fila faltara, un UPDATE no tocaría nada y el panel
 * diría «guardado». Fuera de `actions.ts` para que el test corra esta
 * sentencia.
 */
export async function writeLegalText(input: {
  slug: LegalSlug;
  title: string;
  content: string;
}): Promise<{ updatedAt: Date }> {
  const [row] = await db.execute<{ updatedAt: Date }>(sql`
    INSERT INTO legal_pages (slug, title, content)
    VALUES (${input.slug}, ${input.title}, ${input.content})
    ON CONFLICT (slug) DO UPDATE
       SET content    = EXCLUDED.content,
           updated_at = now()
    RETURNING updated_at AS "updatedAt"`);

  return { updatedAt: new Date(row.updatedAt) };
}
