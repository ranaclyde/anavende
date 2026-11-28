import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { db } from "@/db";
import { writeLegalText, readLegalText } from "@/modules/content/legal-text";
import { sanitizeMarkdown } from "@/modules/content/markdown";
import { LEGAL_PAGES } from "@/modules/content/legal-pages";
import { legalText } from "@/modules/content/schemas";

/**
 * Escribe de verdad: `writeLegalText` abre su propia conexión y una
 * transacción de test no la vería. El texto de «Cómo comprar» se guarda antes
 * y se repone al final.
 */

const valido = (entrada: unknown) => legalText.safeParse(entrada);

describe("las páginas que crea la migración", () => {
  test.each(LEGAL_PAGES.map((p) => p.slug))(
    "«%s» existe y su texto ya es Markdown de la lista blanca",
    async (slug) => {
      const texto = await readLegalText(slug);

      expect(texto).not.toBeNull();
      // Igual a lo que dejaría el sanitizador: guardar sin tocar nada no
      // cambia el texto.
      expect(sanitizeMarkdown(texto!.content)).toBe(texto!.content);
    },
  );

  test("«Garantías y devoluciones» dice cómo arrepentirse (RF-29)", async () => {
    const texto = await readLegalText("garantias");
    expect(texto!.content).toContain("Cómo arrepentirte de una compra");
    expect(texto!.content).toContain("Mis compras");
  });

  test("«Privacidad» nombra lo que se guarda en el navegador", async () => {
    const { content } = (await readLegalText("privacidad"))!;
    for (const cookie of [
      "sesión",
      "compra pendiente",
      "Vistos recientemente",
    ]) {
      expect(content).toContain(cookie);
    }
  });
});

describe("la validación al guardar", () => {
  test("sanitiza: un enlace pierde el enlace y conserva las palabras", () => {
    const r = valido({
      slug: "terminos",
      content: "Mirá [esta página](https://ejemplo.com)",
    });
    expect(r.data?.content).toBe("Mirá esta página");
  });

  test("no deja una página vacía", () => {
    expect(valido({ slug: "terminos", content: "" }).success).toBe(false);
    // Lo que solo tenía una imagen queda vacío después de sanitizar.
    expect(
      valido({ slug: "terminos", content: "![x](https://e.com/a.png)" })
        .success,
    ).toBe(false);
  });

  test("solo acepta las cuatro páginas", () => {
    expect(valido({ slug: "otra", content: "Hola" }).success).toBe(false);
  });

  test("el límite pasa de 5.000: una política de privacidad no entra", () => {
    const largo = "a".repeat(10_000);
    expect(valido({ slug: "privacidad", content: largo }).success).toBe(true);
    expect(
      valido({ slug: "privacidad", content: "a".repeat(15_001) }).success,
    ).toBe(false);
  });
});

describe("escribir", () => {
  let previa: { content: string; updated_at: Date } | undefined;

  beforeAll(async () => {
    [previa] = await db.execute<{ content: string; updated_at: Date }>(sql`
      SELECT content, updated_at FROM legal_pages WHERE slug = 'como-comprar'`);
  });

  afterAll(async () => {
    if (!previa) return;
    await db.execute(sql`
      UPDATE legal_pages
         SET content = ${previa.content}, updated_at = ${previa.updated_at}
       WHERE slug = 'como-comprar'`);
  });

  test("pisa el texto y mueve la fecha, sin tocar el título", async () => {
    const antes = (await readLegalText("como-comprar"))!;

    await writeLegalText({
      slug: "como-comprar",
      title: "Otro título que no se tiene que guardar",
      content: "Texto nuevo.",
    });

    const [fila] = await db.execute<{
      title: string;
      content: string;
      updated_at: Date;
    }>(sql`
      SELECT title, content, updated_at FROM legal_pages
       WHERE slug = 'como-comprar'`);

    expect(fila.content).toBe("Texto nuevo.");
    expect(fila.title).toBe("Cómo comprar");
    expect(new Date(fila.updated_at).getTime()).toBeGreaterThan(
      antes.updatedAt.getTime(),
    );
  });
});
