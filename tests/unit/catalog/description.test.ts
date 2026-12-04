import { sql } from "drizzle-orm";
import { describe, expect, test } from "vitest";

import { db } from "@/db";
import { sanitizeMarkdown } from "@/modules/content/markdown";
import { inRolledBackTransaction, type Tx } from "@/tests/support/transaction";

/**
 * `description` guarda Markdown y la sintaxis parte la subcadena («**HDMI**»
 * no contiene «cable hdmi»), así que §10.1 busca en `description_text`, la
 * proyección generada. Si esa columna o su índice se cayeran, la búsqueda
 * devolvería de menos sin fallar.
 */
const DESCRIPTION = [
  "Cable **HDMI** 2.1 de *alta* velocidad.",
  "",
  "## Qué trae",
  "",
  "- Conector USB-C reforzado",
  "- Modelo XT_500",
].join("\n");

async function createCableWithDescription(tx: Tx, description = DESCRIPTION) {
  const [brand] = await tx.execute<{ id: string }>(sql`
    INSERT INTO brands (name, slug) VALUES ('Probando HDMI', 'probando-hdmi')
    RETURNING id`);
  const [category] = await tx.execute<{ id: string }>(sql`
    INSERT INTO categories (name, slug) VALUES ('Probando Cables', 'probando-cables')
    RETURNING id`);

  const [product] = await tx.execute<{
    id: string;
    descriptionText: string;
  }>(sql`
    INSERT INTO products (name, slug, description, brand_id, category_id, price)
    VALUES ('Cable de video', 'probando-cable-de-video', ${description},
            ${brand.id}, ${category.id}, '9999.00')
    RETURNING id, description_text AS "descriptionText"`);

  return product;
}

/**
 * La consulta de §10.1, recortada. El término va como parámetro, como en
 * producción: interpolarlo sería probar otra consulta.
 */
function search(tx: Tx, term: string) {
  return tx.execute<{ id: string }>(sql`
    WITH q AS (SELECT immutable_unaccent(lower(${term})) AS term)
    SELECT p.id
      FROM products p
      JOIN brands b ON b.id = p.brand_id
      CROSS JOIN q
     WHERE p.is_active
       AND ( immutable_unaccent(lower(p.name))             ILIKE '%' || q.term || '%'
          OR immutable_unaccent(lower(b.name))             ILIKE '%' || q.term || '%'
          OR immutable_unaccent(lower(p.description_text)) ILIKE '%' || q.term || '%'
          OR immutable_unaccent(lower(p.name)) % q.term
          OR immutable_unaccent(lower(b.name)) % q.term )`);
}

describe("la proyección se calcula en la base, no en JavaScript", () => {
  test("`description_text` es una columna GENERADA", async () => {
    const [f] = await db.execute<{ is_generated: string }>(sql`
      SELECT is_generated
        FROM information_schema.columns
       WHERE table_name = 'products' AND column_name = 'description_text'`);
    expect(f?.is_generated).toBe("ALWAYS");
  });

  test("el índice trigrama está sobre la proyección, no sobre el Markdown", async () => {
    // Sobre `description` indexaría un texto que §10.1 no consulta.
    const [f] = await db.execute<{ indexdef: string }>(sql`
      SELECT indexdef FROM pg_indexes
       WHERE indexname = 'products_description_trgm_idx'`);
    expect(f?.indexdef).toContain("description_text");
  });
});

describe("qué le queda al texto proyectado", () => {
  test("se queda sin la sintaxis de Markdown", async () => {
    await inRolledBackTransaction(async (tx) => {
      const { descriptionText } = await createCableWithDescription(tx);
      expect(descriptionText).not.toMatch(/[*#`]/);
    });
  });

  test("el guion sobrevive: «USB-C» sigue siendo «USB-C»", async () => {
    await inRolledBackTransaction(async (tx) => {
      const { descriptionText } = await createCableWithDescription(tx);
      expect(descriptionText).toContain("USB-C");
    });
  });

  test("el guion bajo se va, y eso solo afecta a la búsqueda", async () => {
    await inRolledBackTransaction(async (tx) => {
      const { descriptionText } = await createCableWithDescription(tx);
      expect(descriptionText).toContain("XT500");
    });
  });

  // Lo que guarda el sanitizador: los signos escritos como texto llevan `\`.
  const ESCAPED = sanitizeMarkdown(
    "Medida 10*2 cm, incluye &#91;cable&#93;. Ruta C:\\Windows",
  );

  test("un signo escrito como texto queda tal cual, sin la barra", async () => {
    expect(ESCAPED).toBe(
      "Medida 10\\*2 cm, incluye \\[cable]. Ruta C:\\Windows",
    );
    await inRolledBackTransaction(async (tx) => {
      const { descriptionText } = await createCableWithDescription(tx, ESCAPED);
      expect(descriptionText).toBe(
        "Medida 10*2 cm, incluye [cable]. Ruta C:\\Windows",
      );
    });
  });

  test("y la búsqueda lo encuentra como se escribió", async () => {
    await inRolledBackTransaction(async (tx) => {
      const { id } = await createCableWithDescription(tx, ESCAPED);
      expect(await search(tx, "10*2")).toEqual([{ id }]);
    });
  });

  test("una barra escrita justo antes de una negrita no deja el marcador", async () => {
    // El `\\` escapado no puede tomarse como el escape del `*` que sigue.
    const stored = sanitizeMarkdown("Ruta C:\\\\**negrita**");
    expect(stored).toBe("Ruta C:\\\\**negrita**");
    await inRolledBackTransaction(async (tx) => {
      const { descriptionText } = await createCableWithDescription(tx, stored);
      expect(descriptionText).toBe("Ruta C:\\negrita");
    });
  });
});

describe("la búsqueda de §10.1", () => {
  test("«cable hdmi» encuentra `Cable **HDMI** 2.1`", async () => {
    await inRolledBackTransaction(async (tx) => {
      const product = await createCableWithDescription(tx);
      const found = await search(tx, "cable hdmi");
      expect(found.map((f) => f.id)).toContain(product.id);
    });
  });

  test("la cursiva tampoco parte la subcadena", async () => {
    await inRolledBackTransaction(async (tx) => {
      const product = await createCableWithDescription(tx);
      const found = await search(tx, "alta velocidad");
      expect(found.map((f) => f.id)).toContain(product.id);
    });
  });

  /**
   * La contraprueba: sin ella, los dos de arriba seguirían en verde por el
   * ILIKE sobre el nombre aunque la consulta volviera al Markdown crudo.
   */
  test("sobre `description` NO lo encontraría: por eso existe la proyección", async () => {
    await inRolledBackTransaction(async (tx) => {
      const product = await createCableWithDescription(tx);
      const [raw] = await tx.execute<{ matches: boolean }>(sql`
        SELECT (immutable_unaccent(lower(description)) ILIKE '%cable hdmi%') AS matches
          FROM products WHERE id = ${product.id}`);
      expect(raw.matches).toBe(false);
    });
  });
});
