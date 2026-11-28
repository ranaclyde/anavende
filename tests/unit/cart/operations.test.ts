import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test } from "vitest";

import { db } from "@/db";
import { add, changeQuantity, remove, clear } from "@/modules/cart/operations";
import { countUnits, readCart } from "@/modules/cart/queries";
import { cleanCatalog, createVariant } from "@/tests/support/catalog";
import { cleanCustomers, createCustomer } from "@/tests/support/customers";

/**
 * «Sin sesión» no se prueba acá: el envoltorio de §6.2 rechaza la acción
 * antes de llegar a estas funciones. Sí la otra cara: que un comprador no
 * alcance el carrito de otro (§13.8).
 */
afterEach(async () => {
  await cleanCustomers();
  await cleanCatalog();
});

async function rows(userId: string) {
  return [
    ...(await db.execute<{ variantId: string; quantity: number }>(sql`
      SELECT ci.variant_id AS "variantId", ci.quantity
        FROM cart_items ci
        JOIN carts c ON c.id = ci.cart_id
       WHERE c.user_id = ${userId}
       ORDER BY ci.added_at, ci.id`)),
  ];
}

async function cartCount(userId: string): Promise<number> {
  const [row] = await db.execute<{ n: number }>(sql`
    SELECT count(*)::int AS n FROM carts WHERE user_id = ${userId}`);
  return row.n;
}

async function createCustomerWithoutCart(): Promise<string> {
  const { userId } = await createCustomer();
  await db.execute(sql`DELETE FROM carts WHERE user_id = ${userId}`);
  return userId;
}

describe("add", () => {
  test("la primera vez crea el carrito", async () => {
    const userId = await createCustomerWithoutCart();
    const { variantId } = await createVariant({ total: 5 });

    expect(await add(userId, { variantId, cantidad: 2 })).toEqual({
      quantity: 2,
    });
    expect(await cartCount(userId)).toBe(1);
    expect(await rows(userId)).toEqual([{ variantId, quantity: 2 }]);
  });

  test("lo que ya está suma en el mismo renglón", async () => {
    const { userId } = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });

    await add(userId, { variantId, cantidad: 2 });
    expect(await add(userId, { variantId, cantidad: 1 })).toEqual({
      quantity: 3,
    });
    expect(await rows(userId)).toEqual([{ variantId, quantity: 3 }]);
  });

  test("no deja pasar lo disponible, y lo reservado no está disponible", async () => {
    const { userId } = await createCustomer();
    // 5 en total, 2 comprometidas en órdenes activas: se pueden pedir 3.
    const { variantId } = await createVariant({ total: 5, reserved: 2 });

    await add(userId, { variantId, cantidad: 3 });

    await expect(add(userId, { variantId, cantidad: 1 })).rejects.toMatchObject(
      {
        code: "INSUFFICIENT_STOCK",
        message: "Quedan 3 unidades y ya tenés 3 en el carrito.",
        details: { remaining: 3, inCart: 3 },
      },
    );
    expect(await rows(userId)).toEqual([{ variantId, quantity: 3 }]);
  });

  test("sin stock no entra, y no queda un carrito creado a medias", async () => {
    const userId = await createCustomerWithoutCart();
    const { variantId } = await createVariant({ total: 0 });

    await expect(add(userId, { variantId, cantidad: 1 })).rejects.toMatchObject(
      {
        code: "INSUFFICIENT_STOCK",
        // Sin «este color»: un producto de un solo modelo no tiene color que
        // nombrar.
        message: "Se quedó sin stock.",
      },
    );
    // El carrito se crea en la misma transacción que falla y se revierte con
    // ella.
    expect(await cartCount(userId)).toBe(0);
  });

  test("el stock negativo (RF-24) cuenta como cero", async () => {
    const { userId } = await createCustomer();
    // Una venta cargada sobre unidades que el sistema no tenía.
    const { variantId } = await createVariant({ total: -1 });

    await expect(add(userId, { variantId, cantidad: 1 })).rejects.toMatchObject(
      {
        code: "INSUFFICIENT_STOCK",
        details: { remaining: 0 },
      },
    );
  });

  test("hay un tope por renglón aunque sobre stock", async () => {
    const { userId } = await createCustomer();
    const { variantId } = await createVariant({ total: 500 });

    await add(userId, { variantId, cantidad: 99 });

    await expect(add(userId, { variantId, cantidad: 1 })).rejects.toMatchObject(
      {
        code: "INSUFFICIENT_STOCK",
        details: { remaining: 99, inCart: 99 },
      },
    );
  });

  test("una variante desactivada, o de un producto desactivado, no entra", async () => {
    const { userId } = await createCustomer();
    const inactive = await createVariant({ total: 5 });
    const ofInactiveProduct = await createVariant({ total: 5 });

    await db.execute(sql`
      UPDATE product_variants SET is_active = false
       WHERE id = ${inactive.variantId}`);
    await db.execute(sql`
      UPDATE products SET is_active = false
       WHERE id = ${ofInactiveProduct.productId}`);

    for (const { variantId } of [inactive, ofInactiveProduct]) {
      await expect(
        add(userId, { variantId, cantidad: 1 }),
      ).rejects.toMatchObject({ code: "PRODUCT_UNAVAILABLE" });
    }
    expect(await rows(userId)).toEqual([]);
  });

  test("una variante que no existe da NOT_FOUND", async () => {
    const { userId } = await createCustomer();

    await expect(
      add(userId, { variantId: randomUUID(), cantidad: 1 }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("cambiar la cantidad", () => {
  test("sube dentro de lo disponible y baja", async () => {
    const { userId } = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });
    await add(userId, { variantId, cantidad: 1 });

    await changeQuantity(userId, { variantId, cantidad: 4 });
    expect(await rows(userId)).toEqual([{ variantId, quantity: 4 }]);

    await changeQuantity(userId, { variantId, cantidad: 2 });
    expect(await rows(userId)).toEqual([{ variantId, quantity: 2 }]);
  });

  test("no sube más allá de lo disponible", async () => {
    const { userId } = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });
    await add(userId, { variantId, cantidad: 1 });

    await expect(
      changeQuantity(userId, { variantId, cantidad: 6 }),
    ).rejects.toMatchObject({
      code: "INSUFFICIENT_STOCK",
      message: "Quedan 5 unidades.",
      details: { remaining: 5 },
    });
    expect(await rows(userId)).toEqual([{ variantId, quantity: 1 }]);
  });

  test("bajar se puede aunque el stock ya no alcance, y subir no", async () => {
    const { userId } = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });
    await add(userId, { variantId, cantidad: 4 });

    // Se vendió por otro lado: queda 1 y el carrito tiene 4.
    await db.execute(sql`
      UPDATE product_variants SET stock_total = 1 WHERE id = ${variantId}`);

    await changeQuantity(userId, { variantId, cantidad: 3 });
    expect(await rows(userId)).toEqual([{ variantId, quantity: 3 }]);

    await expect(
      changeQuantity(userId, { variantId, cantidad: 4 }),
    ).rejects.toMatchObject({ code: "INSUFFICIENT_STOCK" });
  });

  test("algo que no está en el carrito da NOT_FOUND", async () => {
    const { userId } = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });

    await expect(
      changeQuantity(userId, { variantId, cantidad: 2 }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("quitar y vaciar", () => {
  test("quitar se lleva un renglón y deja el resto", async () => {
    const { userId } = await createCustomer();
    const a = await createVariant({ total: 5 });
    const b = await createVariant({ total: 5 });
    await add(userId, { variantId: a.variantId, cantidad: 1 });
    await add(userId, { variantId: b.variantId, cantidad: 2 });

    expect(await remove(userId, a.variantId)).toEqual({ removed: true });
    expect(await rows(userId)).toEqual([
      { variantId: b.variantId, quantity: 2 },
    ]);
  });

  test("quitar algo que ya no está no es un error", async () => {
    const { userId } = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });
    await add(userId, { variantId, cantidad: 1 });

    await remove(userId, variantId);
    expect(await remove(userId, variantId)).toEqual({ removed: false });
  });

  test("vaciar se lleva todos los renglones y el carrito queda", async () => {
    const { userId } = await createCustomer();
    const a = await createVariant({ total: 5 });
    const b = await createVariant({ total: 5 });
    await add(userId, { variantId: a.variantId, cantidad: 1 });
    await add(userId, { variantId: b.variantId, cantidad: 2 });

    expect(await clear(userId)).toEqual({ removedCount: 2 });
    expect(await rows(userId)).toEqual([]);
    expect(await cartCount(userId)).toBe(1);
  });
});

describe("aislamiento entre compradores (§13.8)", () => {
  test("nadie lee ni toca el carrito de otro", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });
    await add(ana.userId, { variantId, cantidad: 2 });

    expect(await remove(other.userId, variantId)).toEqual({ removed: false });
    expect(await clear(other.userId)).toEqual({ removedCount: 0 });
    await expect(
      changeQuantity(other.userId, { variantId, cantidad: 5 }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    expect((await readCart(other.userId)).items).toEqual([]);
    expect(await countUnits(other.userId)).toBe(0);

    expect(await rows(ana.userId)).toEqual([{ variantId, quantity: 2 }]);
  });
});

describe("leer el carrito", () => {
  test("los subtotales y el total salen de la base, con el precio final", async () => {
    const { userId } = await createCustomer();
    const discounted = await createVariant({ total: 10 });
    const fullPrice = await createVariant({ total: 10 });

    // Los dos productos cuestan 1000.00; uno con 150.00 de descuento.
    await db.execute(sql`
      UPDATE products SET discount = '150.00'
       WHERE id = ${discounted.productId}`);

    await add(userId, { variantId: discounted.variantId, cantidad: 3 });
    await add(userId, { variantId: fullPrice.variantId, cantidad: 2 });

    const cart = await readCart(userId);

    expect(cart.items).toMatchObject([
      {
        variantId: discounted.variantId,
        price: "1000.00",
        discount: "150.00",
        finalPrice: "850.00",
        quantity: 3,
        subtotal: "2550.00",
        available: 10,
        status: "vigente",
        imageKey: null,
        colorName: null,
      },
      {
        variantId: fullPrice.variantId,
        finalPrice: "1000.00",
        quantity: 2,
        subtotal: "2000.00",
      },
    ]);
    expect(cart.total).toBe("4550.00");
    expect(cart.units).toBe(5);
    expect(await countUnits(userId)).toBe(5);
  });

  test("el precio no se congela: el carrito muestra el vigente (RN-09)", async () => {
    const { userId } = await createCustomer();
    const { variantId, productId } = await createVariant({ total: 10 });
    await add(userId, { variantId, cantidad: 2 });

    await db.execute(sql`
      UPDATE products SET price = '1200.00' WHERE id = ${productId}`);

    const cart = await readCart(userId);
    expect(cart.items[0]).toMatchObject({
      finalPrice: "1200.00",
      subtotal: "2400.00",
    });
    expect(cart.total).toBe("2400.00");
  });

  test("vacío, o sin carrito todavía", async () => {
    const withCart = await createCustomer();
    const withoutCart = await createCustomerWithoutCart();

    for (const userId of [withCart.userId, withoutCart]) {
      expect(await readCart(userId)).toEqual({
        items: [],
        total: "0.00",
        units: 0,
      });
      expect(await countUnits(userId)).toBe(0);
    }
  });
});
