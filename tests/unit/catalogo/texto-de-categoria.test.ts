import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, describe, expect, test } from "vitest";

import { db } from "@/db";
import { readCategoryPage } from "@/modules/catalog/products/shop-categories";
import {
  createCategoryInput,
  editCategoryInput,
  MAX_CATEGORY_TEXT,
} from "@/modules/catalog/schemas";

/** El texto de la página de una categoría, y la lectura que decide si la página existe. */

describe("el texto, al validarlo", () => {
  const id = randomUUID();

  test("vacío o con solo espacios es «sin texto», no una cadena vacía", () => {
    expect(
      createCategoryInput.parse({ name: "Teclados", description: "   " }),
    ).toHaveProperty("description", null);
  });

  test("se guarda sin los espacios de los bordes", () => {
    const r = editCategoryInput.parse({
      id,
      name: "Teclados",
      isFeatured: false,
      description: "  Mecánicos y de membrana.  ",
    });
    expect(r.description).toBe("Mecánicos y de membrana.");
  });

  test("sin el campo, la edición no lo toca", () => {
    const r = editCategoryInput.parse({
      id,
      name: "Teclados",
      isFeatured: true,
    });
    expect(r.description).toBeUndefined();
  });

  test("tiene tope", () => {
    const largo = "a".repeat(MAX_CATEGORY_TEXT + 1);
    expect(
      createCategoryInput.safeParse({ name: "Teclados", description: largo })
        .success,
    ).toBe(false);
  });
});

describe("la categoría de la página", () => {
  const T = `zzc${randomUUID().slice(0, 8)}`;
  const creadas: string[] = [];

  async function una(activa: boolean, texto: string | null) {
    const slug = `${T}-${creadas.length}`;
    const [fila] = await db.execute<{ id: string }>(sql`
      INSERT INTO categories (name, slug, is_active, description)
      VALUES (${`Rubro ${slug}`}, ${slug}, ${activa}, ${texto})
      RETURNING id`);
    creadas.push(fila.id);
    return slug;
  }

  afterAll(async () => {
    for (const id of creadas) {
      await db.execute(sql`DELETE FROM categories WHERE id = ${id}`);
    }
  });

  test("una activa tiene página, con su texto", async () => {
    const slug = await una(true, "Con y sin cable.");
    expect(await readCategoryPage(slug)).toEqual({
      slug,
      name: `Rubro ${slug}`,
      text: "Con y sin cable.",
    });
  });

  test("una desactivada no: da 404, como un producto desactivado", async () => {
    expect(await readCategoryPage(await una(false, null))).toBeNull();
  });

  test("una que no existe, tampoco", async () => {
    expect(await readCategoryPage(`${T}-no-existe`)).toBeNull();
  });
});
