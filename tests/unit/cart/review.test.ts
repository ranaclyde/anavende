import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test } from "vitest";

import { db } from "@/db";
import { add } from "@/modules/cart/operations";
import { countUnits, readCart } from "@/modules/cart/queries";
import { reviewCart } from "@/modules/cart/review";
import { cleanCatalog, createVariant } from "@/tests/support/catalog";
import { cleanCustomers, createCustomer } from "@/tests/support/customers";

/**
 * Cada aviso se prueba dos veces: que sale, y que la segunda revisión ya no lo
 * trae. «Se muestran una vez» (RF-08) es la mitad que se rompe sin que nadie
 * lo note.
 */
afterEach(async () => {
  await cleanCustomers();
  await cleanCatalog();
});

async function cartQuantity(
  userId: string,
  variantId: string,
): Promise<number> {
  const [row] = await db.execute<{ quantity: number }>(sql`
    SELECT ci.quantity
      FROM cart_items ci
      JOIN carts c ON c.id = ci.cart_id
     WHERE c.user_id = ${userId} AND ci.variant_id = ${variantId}`);
  return row.quantity;
}

async function nameOf(productId: string): Promise<string> {
  const [row] = await db.execute<{ name: string }>(sql`
    SELECT name FROM products WHERE id = ${productId}`);
  return row.name;
}

describe("revisar el carrito", () => {
  test("si nada cambió no hay avisos", async () => {
    const { userId } = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });
    await add(userId, { variantId, cantidad: 2 });

    expect(await reviewCart(userId)).toEqual([]);
    expect(await cartQuantity(userId, variantId)).toBe(2);
  });

  test("un comprador sin carrito no tiene nada que revisar", async () => {
    const { userId } = await createCustomer();
    await db.execute(sql`DELETE FROM carts WHERE user_id = ${userId}`);

    expect(await reviewCart(userId)).toEqual([]);
  });

  test("el precio cambiado se avisa con los dos montos, una sola vez", async () => {
    const { userId } = await createCustomer();
    const { variantId, productId } = await createVariant({ total: 5 });
    await add(userId, { variantId, cantidad: 2 });

    await db.execute(sql`
      UPDATE products SET price = '1200.00' WHERE id = ${productId}`);

    expect(await reviewCart(userId)).toEqual([
      {
        kind: "precio",
        variantId,
        name: await nameOf(productId),
        before: "1000.00",
        now: "1200.00",
      },
    ]);
    // Visto el aviso, el vigente pasa a ser el «visto».
    expect(await reviewCart(userId)).toEqual([]);

    // Y el carrito cobra el vigente, no el que se vio (RN-09).
    const cart = await readCart(userId);
    expect(cart.items[0]).toMatchObject({
      finalPrice: "1200.00",
      subtotal: "2400.00",
    });
  });

  test("un descuento nuevo también es un cambio de precio", async () => {
    const { userId } = await createCustomer();
    const { variantId, productId } = await createVariant({ total: 5 });
    await add(userId, { variantId, cantidad: 1 });

    await db.execute(sql`
      UPDATE products SET discount = '250.00' WHERE id = ${productId}`);

    expect(await reviewCart(userId)).toMatchObject([
      { kind: "precio", before: "1000.00", now: "750.00" },
    ]);
  });

  test("agregar de nuevo desde la ficha actualiza el precio visto", async () => {
    const { userId } = await createCustomer();
    const { variantId, productId } = await createVariant({ total: 5 });
    await add(userId, { variantId, cantidad: 1 });

    await db.execute(sql`
      UPDATE products SET price = '1200.00' WHERE id = ${productId}`);
    // Quien agrega está mirando la ficha con el precio nuevo: ya lo vio.
    await add(userId, { variantId, cantidad: 1 });

    expect(await reviewCart(userId)).toEqual([]);
  });

  test("con menos stock baja la cantidad a lo que queda, y avisa una vez", async () => {
    const { userId } = await createCustomer();
    const { variantId, productId } = await createVariant({ total: 5 });
    await add(userId, { variantId, cantidad: 3 });

    await db.execute(sql`
      UPDATE product_variants SET stock_total = 1 WHERE id = ${variantId}`);

    expect(await reviewCart(userId)).toEqual([
      {
        kind: "stock",
        variantId,
        name: await nameOf(productId),
        remaining: 1,
      },
    ]);
    expect(await cartQuantity(userId, variantId)).toBe(1);
    expect(await reviewCart(userId)).toEqual([]);
  });

  test("lo reservado en órdenes activas no cuenta como disponible", async () => {
    const { userId } = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });
    await add(userId, { variantId, cantidad: 4 });

    // Siguen siendo 5, pero 3 ya están comprometidas: se pueden pedir 2.
    await db.execute(sql`
      UPDATE product_variants SET reserved_stock = 3 WHERE id = ${variantId}`);

    expect(await reviewCart(userId)).toMatchObject([
      { kind: "stock", remaining: 2 },
    ]);
    expect(await cartQuantity(userId, variantId)).toBe(2);
  });

  test("precio y stock a la vez: dos avisos, un solo renglón", async () => {
    const { userId } = await createCustomer();
    const { variantId, productId } = await createVariant({ total: 5 });
    await add(userId, { variantId, cantidad: 3 });

    await db.execute(sql`
      UPDATE products SET price = '900.00' WHERE id = ${productId}`);
    await db.execute(sql`
      UPDATE product_variants SET stock_total = 2 WHERE id = ${variantId}`);

    expect(await reviewCart(userId)).toMatchObject([
      { kind: "precio", before: "1000.00", now: "900.00" },
      { kind: "stock", remaining: 2 },
    ]);
    expect(await reviewCart(userId)).toEqual([]);
  });

  test("sin stock no se ajusta: queda marcado y fuera del total", async () => {
    const { userId } = await createCustomer();
    const soldOut = await createVariant({ total: 5 });
    const other = await createVariant({ total: 5 });
    await add(userId, { variantId: soldOut.variantId, cantidad: 2 });
    await add(userId, { variantId: other.variantId, cantidad: 1 });

    await db.execute(sql`
      UPDATE product_variants SET stock_total = 0
       WHERE id = ${soldOut.variantId}`);

    expect(await reviewCart(userId)).toEqual([]);
    // La cantidad no se toca: no puede bajar a cero, y borrarlo sería
    // destructivo; el comprador puede querer esperar a que vuelva.
    expect(await cartQuantity(userId, soldOut.variantId)).toBe(2);

    const cart = await readCart(userId);
    expect(cart.items.map((i) => i.status)).toEqual(["sin-stock", "vigente"]);
    expect(cart.total).toBe("1000.00");
    expect(cart.units).toBe(1);
    expect(await countUnits(userId)).toBe(1);
  });

  test("lo desactivado queda apartado, fuera del total, y no se revisa", async () => {
    const { userId } = await createCustomer();
    const delisted = await createVariant({ total: 5 });
    const other = await createVariant({ total: 5 });
    await add(userId, { variantId: delisted.variantId, cantidad: 2 });
    await add(userId, { variantId: other.variantId, cantidad: 1 });

    // También cambia de precio: de algo que ya no se vende se avisa eso, no
    // el precio.
    await db.execute(sql`
      UPDATE products SET is_active = false, price = '1500.00'
       WHERE id = ${delisted.productId}`);

    expect(await reviewCart(userId)).toEqual([]);

    const cart = await readCart(userId);
    // Sigue en el carrito: es el aviso persistente (RF-08, variante B).
    expect(cart.items.map((i) => i.status)).toEqual([
      "no-disponible",
      "vigente",
    ]);
    expect(cart.total).toBe("1000.00");
    expect(cart.units).toBe(1);
    expect(await countUnits(userId)).toBe(1);
  });

  test("una variante desactivada también se aparta", async () => {
    const { userId } = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });
    await add(userId, { variantId, cantidad: 1 });

    await db.execute(sql`
      UPDATE product_variants SET is_active = false WHERE id = ${variantId}`);

    const cart = await readCart(userId);
    expect(cart.items[0].status).toBe("no-disponible");
    expect(cart.total).toBe("0.00");
  });

  test("la píldora cuenta lo mismo antes y después de la revisión", async () => {
    // El encabezado y la página se arman a la vez: la cuenta puede correr
    // antes de que la revisión ajuste la cantidad.
    const { userId } = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });
    await add(userId, { variantId, cantidad: 3 });

    await db.execute(sql`
      UPDATE product_variants SET stock_total = 1 WHERE id = ${variantId}`);

    expect(await countUnits(userId)).toBe(1);
    await reviewCart(userId);
    expect(await countUnits(userId)).toBe(1);
  });
});
