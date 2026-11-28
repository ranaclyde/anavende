import { sql } from "drizzle-orm";
import { describe, expect, test } from "vitest";

import { saveRelations } from "@/modules/catalog/related-categories";
import { errorReason } from "@/tests/support/errors";
import { inRolledBackTransaction, type Tx } from "@/tests/support/transaction";

/**
 * `saveRelations` y no la Server Action: una recíproca que no crea la
 * inversa, o una dirigida que al quitarse se lleva la del otro lado, no dan
 * error; dan recomendaciones de más o de menos.
 */

async function createCategory(
  tx: Tx,
  name: string,
  isActive = true,
): Promise<string> {
  const [f] = await tx.execute<{ id: string }>(sql`
    INSERT INTO categories (name, slug, is_active)
    VALUES (${`Rel ${name}`}, ${`rel-${name.toLowerCase()}`}, ${isActive})
    RETURNING id`);
  return f.id;
}

/** Las filas que salen de `id`, en su orden: `[otra, recíproca]`. */
async function readRelations(tx: Tx, id: string) {
  const rows = await tx.execute<{ other: string; reciprocal: boolean }>(sql`
    SELECT related_category_id AS other, is_reciprocal AS reciprocal
      FROM category_relations
     WHERE category_id = ${id}
     ORDER BY sort_order`);
  return rows.map((f) => [f.other, f.reciprocal]);
}

async function failureMessage(fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn();
  } catch (e) {
    return errorReason(e);
  }
  throw new Error("se aceptó, y no debía");
}

describe("saveRelations", () => {
  test("una recíproca crea las dos filas; una dirigida, una sola", () =>
    inRolledBackTransaction(async (tx) => {
      const keyboards = await createCategory(tx, "Teclados");
      const pads = await createCategory(tx, "Pads");
      const cases = await createCategory(tx, "Fundas");

      await saveRelations(tx, keyboards, [
        { id: pads, reciprocal: true },
        { id: cases, reciprocal: false },
      ]);

      expect(await readRelations(tx, keyboards)).toEqual([
        [pads, true],
        [cases, false],
      ]);
      expect(await readRelations(tx, pads)).toEqual([[keyboards, true]]);
      expect(await readRelations(tx, cases)).toEqual([]);
    }));

  test("la inversa entra al final de la otra lista, sin desordenarla", () =>
    inRolledBackTransaction(async (tx) => {
      const pads = await createCategory(tx, "Pads");
      const mouses = await createCategory(tx, "Mouses");
      const headphones = await createCategory(tx, "Auris");
      const keyboards = await createCategory(tx, "Teclados");

      await saveRelations(tx, pads, [
        { id: mouses, reciprocal: false },
        { id: headphones, reciprocal: false },
      ]);
      await saveRelations(tx, keyboards, [{ id: pads, reciprocal: true }]);

      expect(await readRelations(tx, pads)).toEqual([
        [mouses, false],
        [headphones, false],
        [keyboards, true],
      ]);
    }));

  test("el orden de la lista es el que se guarda", () =>
    inRolledBackTransaction(async (tx) => {
      const keyboards = await createCategory(tx, "Teclados");
      const pads = await createCategory(tx, "Pads");
      const mouses = await createCategory(tx, "Mouses");

      await saveRelations(tx, keyboards, [
        { id: pads, reciprocal: true },
        { id: mouses, reciprocal: true },
      ]);
      await saveRelations(tx, keyboards, [
        { id: mouses, reciprocal: true },
        { id: pads, reciprocal: true },
      ]);

      expect(await readRelations(tx, keyboards)).toEqual([
        [mouses, true],
        [pads, true],
      ]);
    }));

  test("destildar «Recíproca» borra la inversa y deja la propia", () =>
    inRolledBackTransaction(async (tx) => {
      const notebooks = await createCategory(tx, "Notebooks");
      const cases = await createCategory(tx, "Fundas");

      await saveRelations(tx, notebooks, [{ id: cases, reciprocal: true }]);
      await saveRelations(tx, notebooks, [{ id: cases, reciprocal: false }]);

      expect(await readRelations(tx, notebooks)).toEqual([[cases, false]]);
      expect(await readRelations(tx, cases)).toEqual([]);
    }));

  test("quitar una recíproca la quita de los dos lados", () =>
    inRolledBackTransaction(async (tx) => {
      const keyboards = await createCategory(tx, "Teclados");
      const pads = await createCategory(tx, "Pads");

      await saveRelations(tx, keyboards, [{ id: pads, reciprocal: true }]);
      // Desde el OTRO lado: la relación es una sola, se mire de donde se mire.
      await saveRelations(tx, pads, []);

      expect(await readRelations(tx, keyboards)).toEqual([]);
      expect(await readRelations(tx, pads)).toEqual([]);
    }));

  test("quitar una dirigida no toca la dirigida de vuelta", () =>
    inRolledBackTransaction(async (tx) => {
      const a = await createCategory(tx, "A");
      const b = await createCategory(tx, "B");

      await saveRelations(tx, a, [{ id: b, reciprocal: false }]);
      await saveRelations(tx, b, [{ id: a, reciprocal: false }]);
      await saveRelations(tx, b, []);

      expect(await readRelations(tx, a)).toEqual([[b, false]]);
      expect(await readRelations(tx, b)).toEqual([]);
    }));

  test("una recíproca sobre una dirigida de vuelta la vuelve recíproca", () =>
    inRolledBackTransaction(async (tx) => {
      const notebooks = await createCategory(tx, "Notebooks");
      const cases = await createCategory(tx, "Fundas");

      await saveRelations(tx, notebooks, [{ id: cases, reciprocal: false }]);
      await saveRelations(tx, cases, [{ id: notebooks, reciprocal: true }]);

      expect(await readRelations(tx, notebooks)).toEqual([[cases, true]]);
      expect(await readRelations(tx, cases)).toEqual([[notebooks, true]]);
    }));

  test("no se agrega una inactiva, pero una que ya estaba se conserva", () =>
    inRolledBackTransaction(async (tx) => {
      const keyboards = await createCategory(tx, "Teclados");
      const pads = await createCategory(tx, "Pads");
      const old = await createCategory(tx, "Vieja", false);

      expect(
        await failureMessage(() =>
          tx.transaction((sp) =>
            saveRelations(sp, keyboards, [{ id: old, reciprocal: true }]),
          ),
        ),
      ).toMatch(/inactiva/);

      await saveRelations(tx, keyboards, [{ id: pads, reciprocal: true }]);
      await tx.execute(
        sql`UPDATE categories SET is_active = false WHERE id = ${pads}`,
      );
      // Guardar de nuevo con la misma lista no la rechaza: desactivar la
      // otra no puede dejar a esta sin poder editarse.
      await saveRelations(tx, keyboards, [{ id: pads, reciprocal: true }]);

      expect(await readRelations(tx, keyboards)).toEqual([[pads, true]]);
    }));

  test("una categoría no se relaciona consigo misma", () =>
    inRolledBackTransaction(async (tx) => {
      const keyboards = await createCategory(tx, "Teclados");

      expect(
        await failureMessage(() =>
          saveRelations(tx, keyboards, [{ id: keyboards, reciprocal: true }]),
        ),
      ).toMatch(/consigo misma/);
    }));

  test("borrar una categoría se lleva sus relaciones de los dos lados", () =>
    inRolledBackTransaction(async (tx) => {
      const keyboards = await createCategory(tx, "Teclados");
      const pads = await createCategory(tx, "Pads");

      await saveRelations(tx, keyboards, [{ id: pads, reciprocal: true }]);
      await tx.execute(sql`DELETE FROM categories WHERE id = ${pads}`);

      expect(await readRelations(tx, keyboards)).toEqual([]);
    }));
});
