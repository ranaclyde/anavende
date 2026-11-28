import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test } from "vitest";

import { db } from "@/db";
import { unmark, mark } from "@/modules/users/favorites/operations";
import { parsePending } from "@/modules/users/favorites/pending";
import { parseView } from "@/modules/users/favorites/view";
import {
  isFavorite,
  favoriteIds,
  readFavorites,
} from "@/modules/users/favorites/queries";
import { limpiar, unaVariante, unProducto } from "@/tests/apoyo/catalogo";
import { limpiarCompradores, unComprador } from "@/tests/apoyo/compradores";

/**
 * RF-10 · §5.5, §13.8. El favorito es del PRODUCTO. Que un visitante no pueda
 * guardar lo sostiene el envoltorio de §6.2.
 */

afterEach(async () => {
  await limpiarCompradores();
  await limpiar();
});

async function desactivar(productId: string): Promise<void> {
  await db.execute(
    sql`UPDATE products SET is_active = false WHERE id = ${productId}`,
  );
}

describe("guardar y quitar", () => {
  test("guardar dos veces no es un error, y queda guardado una vez", async () => {
    const { userId } = await unComprador();
    const productId = await unProducto();

    await mark(userId, productId);
    await mark(userId, productId);

    expect(await favoriteIds(userId)).toEqual([productId]);
    expect(await isFavorite(userId, productId)).toBe(true);
  });

  test("un producto desactivado o inexistente no se puede guardar", async () => {
    const { userId } = await unComprador();
    const productId = await unProducto();
    await desactivar(productId);

    for (const id of [productId, randomUUID()]) {
      await expect(mark(userId, id)).rejects.toMatchObject({
        code: "PRODUCT_UNAVAILABLE",
        message: "Ese producto ya no está disponible.",
      });
    }
    expect(await favoriteIds(userId)).toEqual([]);
  });

  test("quitar, y quitar lo que no está no es un error", async () => {
    const { userId } = await unComprador();
    const productId = await unProducto();
    await mark(userId, productId);

    expect(await unmark(userId, productId)).toEqual({ removed: true });
    expect(await unmark(userId, productId)).toEqual({ removed: false });
    expect(await isFavorite(userId, productId)).toBe(false);
  });

  test("lo que se desactivó después se puede quitar igual", async () => {
    const { userId } = await unComprador();
    const productId = await unProducto();
    await mark(userId, productId);
    await desactivar(productId);

    expect(await unmark(userId, productId)).toEqual({ removed: true });
  });
});

describe("aislamiento (§13.8)", () => {
  test("un comprador no ve ni quita los favoritos de otro", async () => {
    const ana = await unComprador();
    const otra = await unComprador();
    const productId = await unProducto();
    await mark(ana.userId, productId);

    expect(await unmark(otra.userId, productId)).toEqual({ removed: false });
    expect(await favoriteIds(otra.userId)).toEqual([]);
    expect(await isFavorite(otra.userId, productId)).toBe(false);
    expect(await readFavorites(otra.userId)).toEqual({
      favorites: [],
      total: 0,
    });

    expect(await isFavorite(ana.userId, productId)).toBe(true);
  });
});

describe("la lista", () => {
  test("último guardado primero, con precio y stock vigentes", async () => {
    const { userId } = await unComprador();
    const viejo = await unaVariante({ total: 3 });
    const nuevo = await unaVariante({ total: 0 });

    await mark(userId, viejo.productId);
    await mark(userId, nuevo.productId);
    // Las dos altas pueden caer en el mismo instante; el orden no puede
    // depender de eso.
    await db.execute(sql`
      UPDATE favorites SET created_at = now() - interval '1 minute'
       WHERE user_id = ${userId} AND product_id = ${viejo.productId}`);

    // RF-10: el precio es el de ahora, no el de cuando se guardó.
    await db.execute(sql`
      UPDATE products SET price = '2500.00' WHERE id = ${viejo.productId}`);

    const { favorites: lista, total } = await readFavorites(userId);

    expect(total).toBe(2);
    expect(lista.map((f) => f.id)).toEqual([nuevo.productId, viejo.productId]);
    expect(lista[1]).toMatchObject({
      precio: "2500.00",
      disponible: 3,
      isActive: true,
    });
    expect(lista[0]).toMatchObject({ disponible: 0, isActive: true });
  });

  test("lo desactivado sigue en la lista, marcado como no activo", async () => {
    const { userId } = await unComprador();
    const productId = await unProducto();
    await mark(userId, productId);
    await desactivar(productId);

    expect((await readFavorites(userId)).favorites).toMatchObject([
      { id: productId, isActive: false },
    ]);
  });

  test("se pagina: cada página trae lo suyo y el total es de todas", async () => {
    const { userId } = await unComprador();
    const ids = [await unProducto(), await unProducto(), await unProducto()];
    for (const [i, id] of ids.entries()) {
      await mark(userId, id);
      // El primero es el más viejo: el orden no depende de que las altas
      // caigan en instantes distintos.
      await db.execute(sql`
        UPDATE favorites SET created_at = now() - make_interval(mins => ${10 - i})
         WHERE user_id = ${userId} AND product_id = ${id}`);
    }

    const primera = await readFavorites(userId, { page: 1, perPage: 2 });
    const segunda = await readFavorites(userId, { page: 2, perPage: 2 });
    const tercera = await readFavorites(userId, { page: 3, perPage: 2 });

    expect(primera.favorites.map((f) => f.id)).toEqual([ids[2], ids[1]]);
    expect(segunda.favorites.map((f) => f.id)).toEqual([ids[0]]);
    expect(tercera).toEqual({ favorites: [], total: 3 });
    expect(primera.total).toBe(3);
  });
});

describe("la vista (lista o tarjetas)", () => {
  test("lista por omisión, y lo que no es una vista conocida también", () => {
    expect(parseView(undefined)).toBe("lista");
    expect(parseView("cualquier-cosa")).toBe("lista");
    expect(parseView("lista")).toBe("lista");
    expect(parseView("tarjetas")).toBe("tarjetas");
  });
});

describe("favorito pendiente (RF-05)", () => {
  test("de la cookie solo vale un uuid; lo demás se ignora", () => {
    const id = randomUUID();

    expect(parsePending(id)).toBe(id);
    expect(parsePending(undefined)).toBeNull();
    expect(parsePending("")).toBeNull();
    expect(parsePending("no-es-un-uuid")).toBeNull();
    expect(parsePending(JSON.stringify({ productId: id }))).toBeNull();
  });
});
