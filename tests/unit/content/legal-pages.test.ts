import { readFileSync } from "node:fs";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { db } from "@/db";
import { writeLegalText, readLegalText } from "@/modules/content/legal-text";
import { sanitizeMarkdown } from "@/modules/content/markdown";
import { LEGAL_PAGES } from "@/modules/content/legal-pages";
import { legalText } from "@/modules/content/schemas.server";
import { inRolledBackTransaction } from "@/tests/support/transaction";

/**
 * Escribe de verdad: `writeLegalText` abre su propia conexión y una
 * transacción de test no la vería. El texto de «Cómo comprar» se guarda antes
 * y se repone al final.
 */

const valid = (input: unknown) => legalText.safeParse(input);

/**
 * El texto que deja la migración, no el que hay hoy en la base: desde ahí lo
 * edita la vendedora en el panel. Se borra la fila y se vuelve a correr la
 * migración dentro de una transacción que se deshace.
 */
async function firstText(slug: string): Promise<string> {
  const migration = readFileSync(
    "db/migrations/0020_paginas_legales.sql",
    "utf8",
  );
  let content = "";
  await inRolledBackTransaction(async (tx) => {
    await tx.execute(sql`DELETE FROM legal_pages WHERE slug = ${slug}`);
    await tx.execute(sql.raw(migration));
    const [row] = await tx.execute<{ content: string }>(
      sql`SELECT content FROM legal_pages WHERE slug = ${slug}`,
    );
    content = row.content;
  });
  return content;
}

describe("las páginas que crea la migración", () => {
  test.each(LEGAL_PAGES.map((p) => p.slug))(
    "«%s» existe y su texto ya es Markdown de la lista blanca",
    async (slug) => {
      const text = await readLegalText(slug);

      expect(text).not.toBeNull();
      // Igual a lo que dejaría el sanitizador: guardar sin tocar nada no
      // cambia el texto.
      expect(sanitizeMarkdown(text!.content)).toBe(text!.content);
    },
  );

  test("«Garantías y devoluciones» dice cómo arrepentirse (RF-29)", async () => {
    const content = await firstText("garantias");
    expect(content).toContain("Cómo arrepentirte de una compra");
    expect(content).toContain("Mis compras");
  });

  test("«Privacidad» nombra lo que se guarda en el navegador", async () => {
    const content = await firstText("privacidad");
    for (const cookie of [
      "sesión",
      "compra pendiente",
      "Vistos recientemente",
    ]) {
      expect(content).toContain(cookie);
    }
  });
});

describe("el atajo de quién vende reemplaza al «Completar» (#246)", () => {
  const COMPLETAR = "**Completar: nombre o razón social, CUIT y domicilio.**";
  const migration = readFileSync(
    "db/migrations/0035_atajo_quien_vende.sql",
    "utf8",
  );

  test("donde sigue escrito, queda el atajo como lo guarda el sanitizador; donde se editó, no toca nada", async () => {
    await inRolledBackTransaction(async (tx) => {
      const original = `### Quién vende\n\n${COMPLETAR}\n\n### Uso del sitio`;
      await tx.execute(
        sql`UPDATE legal_pages SET content = ${original} WHERE slug = 'terminos'`,
      );
      await tx.execute(
        sql`UPDATE legal_pages SET content = 'Texto editado' WHERE slug = 'privacidad'`,
      );

      await tx.execute(sql.raw(migration));

      const rows = await tx.execute<{ slug: string; content: string }>(
        sql`SELECT slug, content FROM legal_pages WHERE slug IN ('terminos', 'privacidad') ORDER BY slug`,
      );
      const bySlug = Object.fromEntries(rows.map((r) => [r.slug, r.content]));

      expect(bySlug.terminos).toBe(
        "### Quién vende\n\n\\[quien-vende]\n\n### Uso del sitio",
      );
      expect(sanitizeMarkdown(bySlug.terminos)).toBe(bySlug.terminos);
      expect(bySlug.privacidad).toBe("Texto editado");
    });
  });
});

describe("la validación al guardar", () => {
  test("sanitiza: un enlace pierde el enlace y conserva las palabras", () => {
    const r = valid({
      slug: "terminos",
      content: "Mirá [esta página](https://ejemplo.com)",
    });
    expect(r.data?.content).toBe("Mirá esta página");
  });

  test("no deja una página vacía", () => {
    expect(valid({ slug: "terminos", content: "" }).success).toBe(false);
    // Lo que solo tenía una imagen queda vacío después de sanitizar.
    expect(
      valid({ slug: "terminos", content: "![x](https://e.com/a.png)" }).success,
    ).toBe(false);
  });

  test("solo acepta las cuatro páginas", () => {
    expect(valid({ slug: "otra", content: "Hola" }).success).toBe(false);
  });

  test("el límite pasa de 5.000: una política de privacidad no entra", () => {
    const contentLength = "a".repeat(10_000);
    expect(valid({ slug: "privacidad", content: contentLength }).success).toBe(
      true,
    );
    expect(
      valid({ slug: "privacidad", content: "a".repeat(15_001) }).success,
    ).toBe(false);
  });
});

describe("writeLegalText", () => {
  let previous: { content: string; updated_at: Date } | undefined;

  beforeAll(async () => {
    [previous] = await db.execute<{ content: string; updated_at: Date }>(sql`
      SELECT content, updated_at FROM legal_pages WHERE slug = 'como-comprar'`);
  });

  afterAll(async () => {
    if (!previous) return;
    await db.execute(sql`
      UPDATE legal_pages
         SET content = ${previous.content}, updated_at = ${previous.updated_at}
       WHERE slug = 'como-comprar'`);
  });

  test("pisa el texto y mueve la fecha, sin tocar el título", async () => {
    const before = (await readLegalText("como-comprar"))!;

    await writeLegalText({
      slug: "como-comprar",
      title: "Otro título que no se tiene que guardar",
      content: "Texto nuevo.",
    });

    const [row] = await db.execute<{
      title: string;
      content: string;
      updated_at: Date;
    }>(sql`
      SELECT title, content, updated_at FROM legal_pages
       WHERE slug = 'como-comprar'`);

    expect(row.content).toBe("Texto nuevo.");
    expect(row.title).toBe("Cómo comprar");
    expect(new Date(row.updated_at).getTime()).toBeGreaterThan(
      before.updatedAt.getTime(),
    );
  });
});
