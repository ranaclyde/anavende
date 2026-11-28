import { sql } from "drizzle-orm";
import { describe, expect, test } from "vitest";

import { saveRelations } from "@/modules/catalog/related-categories";
import { motivoDel } from "@/tests/apoyo/errores";
import { enTransaccionRevertida, type Tx } from "@/tests/apoyo/transaccion";

/**
 * `saveRelations` y no la Server Action: una recíproca que no crea la
 * inversa, o una dirigida que al quitarse se lleva la del otro lado, no dan
 * error; dan recomendaciones de más o de menos.
 */

async function unaCategoria(
  tx: Tx,
  nombre: string,
  activa = true,
): Promise<string> {
  const [f] = await tx.execute<{ id: string }>(sql`
    INSERT INTO categories (name, slug, is_active)
    VALUES (${`Rel ${nombre}`}, ${`rel-${nombre.toLowerCase()}`}, ${activa})
    RETURNING id`);
  return f.id;
}

/** Las filas que salen de `id`, en su orden: `[otra, recíproca]`. */
async function relacionesDe(tx: Tx, id: string) {
  const filas = await tx.execute<{ otra: string; reciproca: boolean }>(sql`
    SELECT related_category_id AS otra, is_reciprocal AS reciproca
      FROM category_relations
     WHERE category_id = ${id}
     ORDER BY sort_order`);
  return filas.map((f) => [f.otra, f.reciproca]);
}

async function falla(fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn();
  } catch (e) {
    return motivoDel(e);
  }
  throw new Error("se aceptó, y no debía");
}

describe("guardarRelaciones", () => {
  test("una recíproca crea las dos filas; una dirigida, una sola", () =>
    enTransaccionRevertida(async (tx) => {
      const teclados = await unaCategoria(tx, "Teclados");
      const pads = await unaCategoria(tx, "Pads");
      const fundas = await unaCategoria(tx, "Fundas");

      await saveRelations(tx, teclados, [
        { id: pads, reciprocal: true },
        { id: fundas, reciprocal: false },
      ]);

      expect(await relacionesDe(tx, teclados)).toEqual([
        [pads, true],
        [fundas, false],
      ]);
      expect(await relacionesDe(tx, pads)).toEqual([[teclados, true]]);
      expect(await relacionesDe(tx, fundas)).toEqual([]);
    }));

  test("la inversa entra al final de la otra lista, sin desordenarla", () =>
    enTransaccionRevertida(async (tx) => {
      const pads = await unaCategoria(tx, "Pads");
      const mouses = await unaCategoria(tx, "Mouses");
      const auris = await unaCategoria(tx, "Auris");
      const teclados = await unaCategoria(tx, "Teclados");

      await saveRelations(tx, pads, [
        { id: mouses, reciprocal: false },
        { id: auris, reciprocal: false },
      ]);
      await saveRelations(tx, teclados, [{ id: pads, reciprocal: true }]);

      expect(await relacionesDe(tx, pads)).toEqual([
        [mouses, false],
        [auris, false],
        [teclados, true],
      ]);
    }));

  test("el orden de la lista es el que se guarda", () =>
    enTransaccionRevertida(async (tx) => {
      const teclados = await unaCategoria(tx, "Teclados");
      const pads = await unaCategoria(tx, "Pads");
      const mouses = await unaCategoria(tx, "Mouses");

      await saveRelations(tx, teclados, [
        { id: pads, reciprocal: true },
        { id: mouses, reciprocal: true },
      ]);
      await saveRelations(tx, teclados, [
        { id: mouses, reciprocal: true },
        { id: pads, reciprocal: true },
      ]);

      expect(await relacionesDe(tx, teclados)).toEqual([
        [mouses, true],
        [pads, true],
      ]);
    }));

  test("destildar «Recíproca» borra la inversa y deja la propia", () =>
    enTransaccionRevertida(async (tx) => {
      const notebooks = await unaCategoria(tx, "Notebooks");
      const fundas = await unaCategoria(tx, "Fundas");

      await saveRelations(tx, notebooks, [{ id: fundas, reciprocal: true }]);
      await saveRelations(tx, notebooks, [{ id: fundas, reciprocal: false }]);

      expect(await relacionesDe(tx, notebooks)).toEqual([[fundas, false]]);
      expect(await relacionesDe(tx, fundas)).toEqual([]);
    }));

  test("quitar una recíproca la quita de los dos lados", () =>
    enTransaccionRevertida(async (tx) => {
      const teclados = await unaCategoria(tx, "Teclados");
      const pads = await unaCategoria(tx, "Pads");

      await saveRelations(tx, teclados, [{ id: pads, reciprocal: true }]);
      // Desde el OTRO lado: la relación es una sola, se mire de donde se mire.
      await saveRelations(tx, pads, []);

      expect(await relacionesDe(tx, teclados)).toEqual([]);
      expect(await relacionesDe(tx, pads)).toEqual([]);
    }));

  test("quitar una dirigida no toca la dirigida de vuelta", () =>
    enTransaccionRevertida(async (tx) => {
      const a = await unaCategoria(tx, "A");
      const b = await unaCategoria(tx, "B");

      await saveRelations(tx, a, [{ id: b, reciprocal: false }]);
      await saveRelations(tx, b, [{ id: a, reciprocal: false }]);
      await saveRelations(tx, b, []);

      expect(await relacionesDe(tx, a)).toEqual([[b, false]]);
      expect(await relacionesDe(tx, b)).toEqual([]);
    }));

  test("una recíproca sobre una dirigida de vuelta la vuelve recíproca", () =>
    enTransaccionRevertida(async (tx) => {
      const notebooks = await unaCategoria(tx, "Notebooks");
      const fundas = await unaCategoria(tx, "Fundas");

      await saveRelations(tx, notebooks, [{ id: fundas, reciprocal: false }]);
      await saveRelations(tx, fundas, [{ id: notebooks, reciprocal: true }]);

      expect(await relacionesDe(tx, notebooks)).toEqual([[fundas, true]]);
      expect(await relacionesDe(tx, fundas)).toEqual([[notebooks, true]]);
    }));

  test("no se agrega una inactiva, pero una que ya estaba se conserva", () =>
    enTransaccionRevertida(async (tx) => {
      const teclados = await unaCategoria(tx, "Teclados");
      const pads = await unaCategoria(tx, "Pads");
      const vieja = await unaCategoria(tx, "Vieja", false);

      expect(
        await falla(() =>
          tx.transaction((sp) =>
            saveRelations(sp, teclados, [{ id: vieja, reciprocal: true }]),
          ),
        ),
      ).toMatch(/inactiva/);

      await saveRelations(tx, teclados, [{ id: pads, reciprocal: true }]);
      await tx.execute(
        sql`UPDATE categories SET is_active = false WHERE id = ${pads}`,
      );
      // Guardar de nuevo con la misma lista no la rechaza: desactivar la
      // otra no puede dejar a esta sin poder editarse.
      await saveRelations(tx, teclados, [{ id: pads, reciprocal: true }]);

      expect(await relacionesDe(tx, teclados)).toEqual([[pads, true]]);
    }));

  test("una categoría no se relaciona consigo misma", () =>
    enTransaccionRevertida(async (tx) => {
      const teclados = await unaCategoria(tx, "Teclados");

      expect(
        await falla(() =>
          saveRelations(tx, teclados, [{ id: teclados, reciprocal: true }]),
        ),
      ).toMatch(/consigo misma/);
    }));

  test("borrar una categoría se lleva sus relaciones de los dos lados", () =>
    enTransaccionRevertida(async (tx) => {
      const teclados = await unaCategoria(tx, "Teclados");
      const pads = await unaCategoria(tx, "Pads");

      await saveRelations(tx, teclados, [{ id: pads, reciprocal: true }]);
      await tx.execute(sql`DELETE FROM categories WHERE id = ${pads}`);

      expect(await relacionesDe(tx, teclados)).toEqual([]);
    }));
});
