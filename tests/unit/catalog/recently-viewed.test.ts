import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { describe, expect, test } from "vitest";

import { recentlyViewedCards } from "@/modules/catalog/products/recently-viewed";
import {
  readIds,
  MAX_RECENTLY_VIEWED,
  addViewed,
} from "@/modules/catalog/products/recently-viewed-cookie";
import { inRolledBackTransaction, type Tx } from "@/tests/support/transaction";

/**
 * La cookie la escribe el navegador, así que se lee sin confiar en ella. La
 * consulta respeta el orden de la lista y muestra lo vigente, no lo de la
 * visita.
 */

const id = () => randomUUID();

describe("la cookie", () => {
  test("lo nuevo va primero, y lo repetido sube en vez de duplicarse", () => {
    const [a, b, c] = [id(), id(), id()];
    let value = addViewed(undefined, a);
    value = addViewed(value, b);
    value = addViewed(value, c);
    value = addViewed(value, a);

    expect(readIds(value)).toEqual([a, c, b]);
  });

  test("guarda los últimos diez", () => {
    const ids = Array.from({ length: 12 }, id);
    const value = ids.reduce<string | undefined>(addViewed, undefined);

    expect(readIds(value)).toEqual(ids.reverse().slice(0, MAX_RECENTLY_VIEWED));
  });

  test("descarta lo que no es un id, venga de donde venga", () => {
    const a = id();
    expect(readIds(`${a}.basura.' OR 1=1.${a}`)).toEqual([a]);
    expect(readIds("")).toEqual([]);
    expect(readIds(undefined)).toEqual([]);
  });
});

async function prepare(tx: Tx) {
  const suffix = randomUUID().slice(0, 8);
  const [m] = await tx.execute<{ id: string }>(sql`
    INSERT INTO brands (name, slug) VALUES (${`Marca ${suffix}`}, ${`marca-${suffix}`})
    RETURNING id`);
  const [c] = await tx.execute<{ id: string }>(sql`
    INSERT INTO categories (name, slug) VALUES (${`Rubro ${suffix}`}, ${`rubro-${suffix}`})
    RETURNING id`);

  return async (name: string, price = 1000, isActive = true) => {
    const [p] = await tx.execute<{ id: string }>(sql`
      INSERT INTO products (name, slug, brand_id, category_id, price, is_active)
      VALUES (${name}, ${`${name}-${suffix}`.toLowerCase()}, ${m.id}, ${c.id},
              ${price.toFixed(2)}, ${isActive})
      RETURNING id`);
    return p.id;
  };
}

const names = (list: { name: string }[]) => list.map((p) => p.name);

describe("recentlyViewedCards", () => {
  test("en el orden de la lista, sin inactivos ni el que se está viendo", () =>
    inRolledBackTransaction(async (tx) => {
      const product = await prepare(tx);
      const a = await product("A");
      const b = await product("B");
      const c = await product("C");
      const inactive = await product("Inactivo", 1000, false);

      const list = [c, inactive, a, b, id()];
      expect(names(await recentlyViewedCards(list, null, tx))).toEqual([
        "C",
        "A",
        "B",
      ]);
      expect(names(await recentlyViewedCards(list, a, tx))).toEqual(["C", "B"]);
    }));

  test("el precio es el de ahora, no el de la visita", () =>
    inRolledBackTransaction(async (tx) => {
      const product = await prepare(tx);
      const a = await product("A", 27500);
      const b = await product("B");
      await tx.execute(sql`UPDATE products SET price = 24500 WHERE id = ${a}`);

      const [card] = await recentlyViewedCards([a, b], null, tx);
      expect(card.finalPrice).toBe("24500.00");
    }));

  test("con menos de dos para mostrar, no hay bloque", () =>
    inRolledBackTransaction(async (tx) => {
      const product = await prepare(tx);
      const a = await product("A");
      const b = await product("B");
      const inactive = await product("Inactivo", 1000, false);

      expect(await recentlyViewedCards([a], null, tx)).toEqual([]);
      // Dos en la lista, pero uno es el que se está viendo.
      expect(await recentlyViewedCards([a, b], a, tx)).toEqual([]);
      // Dos en la lista, pero uno ya no se vende.
      expect(await recentlyViewedCards([a, inactive], null, tx)).toEqual([]);
    }));
});
