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
import {
  cleanCatalog,
  createVariant,
  createProduct,
} from "@/tests/support/catalog";
import { cleanCustomers, createCustomer } from "@/tests/support/customers";

/**
 * RF-10 · §5.5, §13.8. El favorito es del PRODUCTO. Que un visitante no pueda
 * guardar lo sostiene el envoltorio de §6.2.
 */

afterEach(async () => {
  await cleanCustomers();
  await cleanCatalog();
});

async function deactivate(productId: string): Promise<void> {
  await db.execute(
    sql`UPDATE products SET is_active = false WHERE id = ${productId}`,
  );
}

describe("guardar y quitar", () => {
  test("guardar dos veces no es un error, y queda guardado una vez", async () => {
    const { userId } = await createCustomer();
    const productId = await createProduct();

    await mark(userId, productId);
    await mark(userId, productId);

    expect(await favoriteIds(userId)).toEqual([productId]);
    expect(await isFavorite(userId, productId)).toBe(true);
  });

  test("un producto desactivado o inexistente no se puede guardar", async () => {
    const { userId } = await createCustomer();
    const productId = await createProduct();
    await deactivate(productId);

    for (const id of [productId, randomUUID()]) {
      await expect(mark(userId, id)).rejects.toMatchObject({
        code: "PRODUCT_UNAVAILABLE",
        message: "Ese producto ya no está disponible.",
      });
    }
    expect(await favoriteIds(userId)).toEqual([]);
  });

  test("quitar, y quitar lo que no está no es un error", async () => {
    const { userId } = await createCustomer();
    const productId = await createProduct();
    await mark(userId, productId);

    expect(await unmark(userId, productId)).toEqual({ removed: true });
    expect(await unmark(userId, productId)).toEqual({ removed: false });
    expect(await isFavorite(userId, productId)).toBe(false);
  });

  test("lo que se desactivó después se puede quitar igual", async () => {
    const { userId } = await createCustomer();
    const productId = await createProduct();
    await mark(userId, productId);
    await deactivate(productId);

    expect(await unmark(userId, productId)).toEqual({ removed: true });
  });
});

describe("aislamiento (§13.8)", () => {
  test("un comprador no ve ni quita los favoritos de otro", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    const productId = await createProduct();
    await mark(ana.userId, productId);

    expect(await unmark(other.userId, productId)).toEqual({ removed: false });
    expect(await favoriteIds(other.userId)).toEqual([]);
    expect(await isFavorite(other.userId, productId)).toBe(false);
    expect(await readFavorites(other.userId)).toEqual({
      favorites: [],
      total: 0,
    });

    expect(await isFavorite(ana.userId, productId)).toBe(true);
  });
});

describe("la lista", () => {
  test("último guardado primero, con precio y stock vigentes", async () => {
    const { userId } = await createCustomer();
    const old = await createVariant({ total: 3 });
    const next = await createVariant({ total: 0 });

    await mark(userId, old.productId);
    await mark(userId, next.productId);
    // Las dos altas pueden caer en el mismo instante; el orden no puede
    // depender de eso.
    await db.execute(sql`
      UPDATE favorites SET created_at = now() - interval '1 minute'
       WHERE user_id = ${userId} AND product_id = ${old.productId}`);

    // RF-10: el precio es el de ahora, no el de cuando se guardó.
    await db.execute(sql`
      UPDATE products SET price = '2500.00' WHERE id = ${old.productId}`);

    const { favorites: list, total } = await readFavorites(userId);

    expect(total).toBe(2);
    expect(list.map((f) => f.id)).toEqual([next.productId, old.productId]);
    expect(list[1]).toMatchObject({
      price: "2500.00",
      available: 3,
      isActive: true,
    });
    expect(list[0]).toMatchObject({ available: 0, isActive: true });
  });

  test("lo desactivado sigue en la lista, marcado como no activo", async () => {
    const { userId } = await createCustomer();
    const productId = await createProduct();
    await mark(userId, productId);
    await deactivate(productId);

    expect((await readFavorites(userId)).favorites).toMatchObject([
      { id: productId, isActive: false },
    ]);
  });

  test("se pagina: cada página trae lo suyo y el total es de todas", async () => {
    const { userId } = await createCustomer();
    const ids = [
      await createProduct(),
      await createProduct(),
      await createProduct(),
    ];
    for (const [i, id] of ids.entries()) {
      await mark(userId, id);
      // El primero es el más viejo: el orden no depende de que las altas
      // caigan en instantes distintos.
      await db.execute(sql`
        UPDATE favorites SET created_at = now() - make_interval(mins => ${10 - i})
         WHERE user_id = ${userId} AND product_id = ${id}`);
    }

    const first = await readFavorites(userId, { page: 1, perPage: 2 });
    const second = await readFavorites(userId, { page: 2, perPage: 2 });
    const third = await readFavorites(userId, { page: 3, perPage: 2 });

    expect(first.favorites.map((f) => f.id)).toEqual([ids[2], ids[1]]);
    expect(second.favorites.map((f) => f.id)).toEqual([ids[0]]);
    expect(third).toEqual({ favorites: [], total: 3 });
    expect(first.total).toBe(3);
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
