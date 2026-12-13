import { sql } from "drizzle-orm";
import { z } from "zod";
import { afterEach, describe, expect, test } from "vitest";

import { db } from "@/db";
import { newActionKey } from "@/lib/action-key";
import { claimActionKey } from "@/lib/action-keys";
import { twoAtOnce } from "@/tests/support/concurrency";

/**
 * Las claves de idempotencia de las acciones que suman (TS §8.5, #248): una
 * clave se usa una sola vez, y la de una transacción deshecha no cuenta.
 */

const used: string[] = [];

function key(): string {
  const k = newActionKey();
  used.push(k);
  return k;
}

async function stored(k: string): Promise<number> {
  const [row] = await db.execute<{ n: number }>(
    sql`SELECT count(*)::int AS n FROM action_keys WHERE key = ${k}`,
  );
  return row.n;
}

afterEach(async () => {
  for (const k of used.splice(0)) {
    await db.execute(sql`DELETE FROM action_keys WHERE key = ${k}`);
  }
});

describe("newActionKey", () => {
  test("es un UUID, y cada una es distinta", () => {
    const a = newActionKey();
    const b = newActionKey();
    expect(z.uuid().safeParse(a).success).toBe(true);
    expect(z.uuid().safeParse(b).success).toBe(true);
    expect(a).not.toBe(b);
  });
});

describe("claimActionKey", () => {
  test("la primera vez la toma; la segunda, no", async () => {
    const k = key();
    expect(await db.transaction((tx) => claimActionKey(tx, k, "test"))).toBe(
      true,
    );
    expect(await db.transaction((tx) => claimActionKey(tx, k, "test"))).toBe(
      false,
    );
  });

  test("si la transacción se deshace, la clave no queda", async () => {
    const k = key();
    await expect(
      db.transaction(async (tx) => {
        await claimActionKey(tx, k, "test");
        throw new Error("falló después de tomarla");
      }),
    ).rejects.toThrow("falló después de tomarla");

    expect(await stored(k)).toBe(0);
    expect(await db.transaction((tx) => claimActionKey(tx, k, "test"))).toBe(
      true,
    );
  });

  test("dos a la vez con la misma clave: solo una la toma", async () => {
    const k = key();
    const [a, b] = await twoAtOnce(
      (tx) => claimActionKey(tx, k, "test"),
      (tx) => claimActionKey(tx, k, "test"),
    );
    const results = [a, b].map((r) =>
      r.status === "fulfilled" ? r.value : r.reason,
    );
    expect(results.sort()).toEqual([false, true]);
  });
});
