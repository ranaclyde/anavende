import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { describe, expect, test } from "vitest";

import { recentlyViewedCards } from "@/modules/catalog/products/recently-viewed";
import {
  readIds,
  MAX_RECENTLY_VIEWED,
  addViewed,
} from "@/modules/catalog/products/recently-viewed-cookie";
import { enTransaccionRevertida, type Tx } from "@/tests/apoyo/transaccion";

/**
 * La cookie la escribe el navegador, así que se lee sin confiar en ella. La
 * consulta respeta el orden de la lista y muestra lo vigente, no lo de la
 * visita.
 */

const id = () => randomUUID();

describe("la cookie", () => {
  test("lo nuevo va primero, y lo repetido sube en vez de duplicarse", () => {
    const [a, b, c] = [id(), id(), id()];
    let valor = addViewed(undefined, a);
    valor = addViewed(valor, b);
    valor = addViewed(valor, c);
    valor = addViewed(valor, a);

    expect(readIds(valor)).toEqual([a, c, b]);
  });

  test("guarda los últimos diez", () => {
    const ids = Array.from({ length: 12 }, id);
    const valor = ids.reduce<string | undefined>(addViewed, undefined);

    expect(readIds(valor)).toEqual(ids.reverse().slice(0, MAX_RECENTLY_VIEWED));
  });

  test("descarta lo que no es un id, venga de donde venga", () => {
    const a = id();
    expect(readIds(`${a}.basura.' OR 1=1.${a}`)).toEqual([a]);
    expect(readIds("")).toEqual([]);
    expect(readIds(undefined)).toEqual([]);
  });
});

async function preparar(tx: Tx) {
  const sufijo = randomUUID().slice(0, 8);
  const [m] = await tx.execute<{ id: string }>(sql`
    INSERT INTO brands (name, slug) VALUES (${`Marca ${sufijo}`}, ${`marca-${sufijo}`})
    RETURNING id`);
  const [c] = await tx.execute<{ id: string }>(sql`
    INSERT INTO categories (name, slug) VALUES (${`Rubro ${sufijo}`}, ${`rubro-${sufijo}`})
    RETURNING id`);

  return async (nombre: string, precio = 1000, activo = true) => {
    const [p] = await tx.execute<{ id: string }>(sql`
      INSERT INTO products (name, slug, brand_id, category_id, price, is_active)
      VALUES (${nombre}, ${`${nombre}-${sufijo}`.toLowerCase()}, ${m.id}, ${c.id},
              ${precio.toFixed(2)}, ${activo})
      RETURNING id`);
    return p.id;
  };
}

const nombres = (lista: { nombre: string }[]) => lista.map((p) => p.nombre);

describe("tarjetasDeVistos", () => {
  test("en el orden de la lista, sin inactivos ni el que se está viendo", () =>
    enTransaccionRevertida(async (tx) => {
      const producto = await preparar(tx);
      const a = await producto("A");
      const b = await producto("B");
      const c = await producto("C");
      const inactivo = await producto("Inactivo", 1000, false);

      const lista = [c, inactivo, a, b, id()];
      expect(nombres(await recentlyViewedCards(lista, null, tx))).toEqual([
        "C",
        "A",
        "B",
      ]);
      expect(nombres(await recentlyViewedCards(lista, a, tx))).toEqual([
        "C",
        "B",
      ]);
    }));

  test("el precio es el de ahora, no el de la visita", () =>
    enTransaccionRevertida(async (tx) => {
      const producto = await preparar(tx);
      const a = await producto("A", 27500);
      const b = await producto("B");
      await tx.execute(sql`UPDATE products SET price = 24500 WHERE id = ${a}`);

      const [tarjeta] = await recentlyViewedCards([a, b], null, tx);
      expect(tarjeta.precioFinal).toBe("24500.00");
    }));

  test("con menos de dos para mostrar, no hay bloque", () =>
    enTransaccionRevertida(async (tx) => {
      const producto = await preparar(tx);
      const a = await producto("A");
      const b = await producto("B");
      const inactivo = await producto("Inactivo", 1000, false);

      expect(await recentlyViewedCards([a], null, tx)).toEqual([]);
      // Dos en la lista, pero uno es el que se está viendo.
      expect(await recentlyViewedCards([a, b], a, tx)).toEqual([]);
      // Dos en la lista, pero uno ya no se vende.
      expect(await recentlyViewedCards([a, inactivo], null, tx)).toEqual([]);
    }));
});
