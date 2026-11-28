import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test, vi } from "vitest";

import { db } from "@/db";
import {
  counters,
  cleanCatalog,
  stockMovements,
  createVariant,
  createProduct,
} from "@/tests/support/catalog";
import { cleanCustomers, createCustomer } from "@/tests/support/customers";

/**
 * El globo de «Reponer» escribe varias variantes de una vez. Se prueba que sea
 * una sola transacción, que cada ajuste asiente su movimiento (§8.3) y que no
 * se pueda mover el stock de otro producto: `productId` y `variantId` llegan
 * los dos del cliente.
 */

const session = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@/lib/session", () => ({ getSession: async () => session.current }));
vi.mock("@sentry/nextjs", () => ({ captureException: () => undefined }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

const { readForRestock, saveRestock } =
  await import("@/modules/catalog/variants/actions");

function asSession(userId: string, role: "admin" | "customer") {
  session.current = {
    identity: { userId, email: "ana@ejemplo.test", emailVerified: true },
    role,
    profile: {
      id: userId,
      email: "ana@ejemplo.test",
      isBanned: false,
      banReason: null,
      closureRequestedAt: null,
    },
  };
}

const colors: string[] = [];

afterEach(async () => {
  session.current = null;
  await cleanCustomers();
  await cleanCatalog();
  for (const id of colors.splice(0)) {
    await db.execute(sql`DELETE FROM colors WHERE id = ${id}`);
  }
});

/**
 * Los colores se crean acá y no se toman del seed: con un `OFFSET`, el archivo
 * dependería de que la base traiga por lo menos dos.
 */
async function createTwoColorProduct(
  a: { total: number; reserved?: number },
  b: { total: number; reserved?: number },
) {
  const productId = await createProduct();

  const createColor = async () => {
    const suffix = crypto.randomUUID().slice(0, 8);
    const [c] = await db.execute<{ id: string }>(sql`
      INSERT INTO colors (name, slug, hex_code)
      VALUES (${`Prueba ${suffix}`}, ${`prueba-${suffix}`}, '#123456')
      RETURNING id`);
    colors.push(c.id);
    return c.id;
  };

  const insert = async (
    s: { total: number; reserved?: number },
    colorId: string,
  ) => {
    const [v] = await db.execute<{ id: string }>(sql`
      INSERT INTO product_variants
        (product_id, color_id, stock_total, reserved_stock)
      VALUES (${productId}, ${colorId}, ${s.total}, ${s.reserved ?? 0})
      RETURNING id`);
    return v.id;
  };

  return {
    productId,
    first: await insert(a, await createColor()),
    second: await insert(b, await createColor()),
  };
}

describe("quién puede reponer (§6.2)", () => {
  test("un comprador no puede, ni leer ni escribir", async () => {
    const { productId, variantId } = await createVariant({ total: 5 });
    const customer = await createCustomer();
    asSession(customer.userId, "customer");

    expect((await readForRestock({ productId })).ok).toBe(false);
    const r = await saveRestock({
      productId,
      adjustments: [{ variantId, newTotal: 99 }],
    });
    expect(r.ok).toBe(false);
    expect((await counters(variantId)).stockTotal).toBe(5);
  });
});

describe("reponer (RF-16)", () => {
  test("escribe los dos colores y asienta un movimiento por cada uno", async () => {
    const admin = await createCustomer();
    await db.execute(
      sql`UPDATE user_profiles SET role = 'admin' WHERE id = ${admin.userId}`,
    );
    asSession(admin.userId, "admin");

    const { productId, first, second } = await createTwoColorProduct(
      { total: 2 },
      { total: 10 },
    );

    const r = await saveRestock({
      productId,
      adjustments: [
        { variantId: first, newTotal: 7 },
        { variantId: second, newTotal: 12 },
      ],
    });

    expect(r.ok).toBe(true);
    expect((await counters(first)).stockTotal).toBe(7);
    expect((await counters(second)).stockTotal).toBe(12);

    const movements = await stockMovements(first);
    expect(movements).toHaveLength(1);
    expect(movements[0].quantity).toBe(5);
    expect(movements[0].stockAfter).toBe(7);
    expect(movements[0].note).toBe("Reposición desde el listado");
  });

  test("el color que no cambió no ensucia el libro", async () => {
    const admin = await createCustomer();
    await db.execute(
      sql`UPDATE user_profiles SET role = 'admin' WHERE id = ${admin.userId}`,
    );
    asSession(admin.userId, "admin");

    const { productId, first, second } = await createTwoColorProduct(
      { total: 2 },
      { total: 10 },
    );

    // El globo manda siempre las dos, hayan cambiado o no.
    await saveRestock({
      productId,
      adjustments: [
        { variantId: first, newTotal: 7 },
        { variantId: second, newTotal: 10 },
      ],
    });

    expect(await stockMovements(first)).toHaveLength(1);
    expect(await stockMovements(second)).toHaveLength(0);
  });

  test("si un color es rechazado, el otro NO queda guardado", async () => {
    const admin = await createCustomer();
    await db.execute(
      sql`UPDATE user_profiles SET role = 'admin' WHERE id = ${admin.userId}`,
    );
    asSession(admin.userId, "admin");

    // La segunda tiene 4 reservadas: bajarla a 1 se rechaza.
    const { productId, first, second } = await createTwoColorProduct(
      { total: 2 },
      { total: 10, reserved: 4 },
    );

    const r = await saveRestock({
      productId,
      adjustments: [
        { variantId: first, newTotal: 50 },
        { variantId: second, newTotal: 1 },
      ],
    });

    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toContain("no puede bajar de 4");

    // La primera, válida y antes en la lista, tampoco se guardó.
    expect((await counters(first)).stockTotal).toBe(2);
    expect((await counters(second)).stockTotal).toBe(10);
    expect(await stockMovements(first)).toHaveLength(0);
  });

  test("no se puede mover el stock de una variante de otro producto", async () => {
    const admin = await createCustomer();
    await db.execute(
      sql`UPDATE user_profiles SET role = 'admin' WHERE id = ${admin.userId}`,
    );
    asSession(admin.userId, "admin");

    const own = await createVariant({ total: 1 });
    const foreign = await createVariant({ total: 5 });

    const r = await saveRestock({
      productId: own.productId,
      adjustments: [{ variantId: foreign.variantId, newTotal: 999 }],
    });

    expect(r.ok).toBe(false);
    expect((await counters(foreign.variantId)).stockTotal).toBe(5);
  });

  test("el stock negativo se rechaza antes de llegar a la base (RF-16)", async () => {
    const admin = await createCustomer();
    await db.execute(
      sql`UPDATE user_profiles SET role = 'admin' WHERE id = ${admin.userId}`,
    );
    asSession(admin.userId, "admin");

    const { productId, variantId } = await createVariant({ total: 3 });
    const r = await saveRestock({
      productId,
      adjustments: [{ variantId, newTotal: -1 }],
    });

    expect(r.ok).toBe(false);
    expect((await counters(variantId)).stockTotal).toBe(3);
  });
});

describe("lo que el globo lee", () => {
  test("trae los colores con su reservado y su disponible", async () => {
    const admin = await createCustomer();
    await db.execute(
      sql`UPDATE user_profiles SET role = 'admin' WHERE id = ${admin.userId}`,
    );
    asSession(admin.userId, "admin");

    const { productId } = await createTwoColorProduct(
      { total: 10, reserved: 4 },
      { total: 3 },
    );

    const r = await readForRestock({ productId });
    expect(r.ok).toBe(true);
    if (!r.ok) return;

    expect(r.data.variants).toHaveLength(2);
    const withReservations = r.data.variants.find(
      (v) => v.reservedStock === 4,
    )!;
    expect(withReservations.stockTotal).toBe(10);
    expect(withReservations.available).toBe(6);
    expect(withReservations.colorName).not.toBeNull();
  });
});
