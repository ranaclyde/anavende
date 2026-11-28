import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test } from "vitest";

import { db } from "@/db";
import {
  countPendingClosures,
  activeOrdersMessage,
  activeOrders,
  requestAccountClosure,
  withdrawClosure,
} from "@/modules/users/closure/operations";
import { limpiarCompradores, unComprador } from "@/tests/apoyo/compradores";

/**
 * RF-34, RN-13 · TS §13.5b. La solo lectura con la baja pedida la hace
 * cumplir el envoltorio (`envoltorio-baja.test.ts`).
 */

afterEach(async () => {
  await limpiarCompradores();
});

async function estado(userId: string) {
  const [fila] = await db.execute<{
    pedidaEl: string | null;
    motivo: string | null;
  }>(sql`
    SELECT closure_requested_at AS "pedidaEl", closure_reason AS motivo
      FROM user_profiles WHERE id = ${userId}`);
  return fila;
}

/** Una orden web activa del comprador. `limpiarCompradores` la borra. */
async function unaOrdenActivaDe(userId: string): Promise<number> {
  const [orden] = await db.execute<{ numero: number }>(sql`
    INSERT INTO orders (origin, status, customer_name, customer_phone, user_id)
    VALUES ('web', 'activa', 'Compradora', '+5491155550000', ${userId})
    RETURNING order_number AS numero`);
  return orden.numero;
}

describe("pedir la baja", () => {
  test("queda pedida, con fecha y motivo", async () => {
    const { userId } = await unComprador();

    const { requestedOn } = await requestAccountClosure(
      userId,
      "Ya no compro por acá",
    );

    expect(requestedOn).toEqual(expect.any(String));
    expect(await estado(userId)).toEqual({
      pedidaEl: requestedOn,
      motivo: "Ya no compro por acá",
    });
  });

  test("pedirla dos veces no pisa el motivo del primer pedido", async () => {
    const { userId } = await unComprador();

    const primera = await requestAccountClosure(userId, "El primero");
    const segunda = await requestAccountClosure(userId, "El segundo");

    expect(segunda.requestedOn).toEqual(primera.requestedOn);
    expect((await estado(userId)).motivo).toBe("El primero");
  });

  test("con órdenes activas no procede, y dice cuáles", async () => {
    const { userId } = await unComprador();
    const numero = await unaOrdenActivaDe(userId);

    await expect(requestAccountClosure(userId, "Me voy")).rejects.toMatchObject(
      {
        code: "ACCOUNT_HAS_ACTIVE_ORDERS",
        message: activeOrdersMessage([{ orderNumber: numero }]),
        details: { orders: [numero] },
      },
    );
    expect(await activeOrders(userId)).toEqual([{ orderNumber: numero }]);
    expect((await estado(userId)).pedidaEl).toBeNull();
  });

  test("una administradora no la pide desde la tienda", async () => {
    const { userId } = await unComprador();
    await db.execute(
      sql`UPDATE user_profiles SET role = 'admin' WHERE id = ${userId}`,
    );

    await expect(requestAccountClosure(userId, "Me voy")).rejects.toMatchObject(
      {
        code: "FORBIDDEN",
      },
    );
    expect((await estado(userId)).pedidaEl).toBeNull();
  });

  test("el motivo lo exige la base, no solo el formulario", async () => {
    const { userId } = await unComprador();

    await expect(
      db.execute(sql`
        UPDATE user_profiles SET closure_requested_at = now() WHERE id = ${userId}`),
    ).rejects.toThrow();
  });
});

describe("retirar el pedido", () => {
  test("deja la cuenta como estaba, y retirar sin pedido no es un error", async () => {
    const { userId } = await unComprador();
    await requestAccountClosure(userId, "Me voy");

    expect(await withdrawClosure(userId)).toEqual({ withdrawn: true });
    expect(await estado(userId)).toEqual({ pedidaEl: null, motivo: null });
    expect(await withdrawClosure(userId)).toEqual({ withdrawn: false });
  });

  test("después de retirarla se puede volver a pedir, con otro motivo", async () => {
    const { userId } = await unComprador();
    await requestAccountClosure(userId, "El primero");
    await withdrawClosure(userId);

    await requestAccountClosure(userId, "El segundo");

    expect((await estado(userId)).motivo).toBe("El segundo");
  });
});

describe("el panel", () => {
  test("cuenta las bajas pedidas, y las retiradas dejan de contar", async () => {
    const antes = await countPendingClosures();
    const ana = await unComprador();
    const otra = await unComprador();

    await requestAccountClosure(ana.userId, "Me voy");
    await requestAccountClosure(otra.userId, "Yo también");
    expect(await countPendingClosures()).toBe(antes + 2);

    await withdrawClosure(otra.userId);
    expect(await countPendingClosures()).toBe(antes + 1);
  });
});

describe("el mensaje de las órdenes activas (RF-34)", () => {
  test("dice cuántas y cuáles, en singular y en plural", () => {
    expect(activeOrdersMessage([{ orderNumber: 12 }])).toBe(
      "Tenés 1 orden activa (la #12). Podés cancelarla desde «Mis compras» o esperar a que se finalice, y después pedir la baja.",
    );
    expect(
      activeOrdersMessage([{ orderNumber: 12 }, { orderNumber: 15 }]),
    ).toBe(
      "Tenés 2 órdenes activas (la #12 y la #15). Podés cancelarlas desde «Mis compras» o esperar a que se finalicen, y después pedir la baja.",
    );
    expect(
      activeOrdersMessage([
        { orderNumber: 1 },
        { orderNumber: 2 },
        { orderNumber: 3 },
      ]),
    ).toContain("(la #1, la #2 y la #3)");
  });
});
