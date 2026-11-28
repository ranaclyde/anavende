import { sql } from "drizzle-orm";
import postgres from "postgres";
import { afterAll, afterEach, describe, expect, test } from "vitest";

import { db } from "@/db";
import { cleanUnverifiedAccounts } from "@/scripts/clean-accounts.mjs";
import { cleanCustomers, createCustomer } from "@/tests/support/customers";

/**
 * La limpieza de cuentas sin verificar, TS §16. Con una ventana de 10.000
 * horas y no de 48: borra de verdad en la base de `next dev`, y con 48 se
 * llevaría las cuentas sin verificar que quedaron de probar a mano.
 */

const HOURS = 10_000; // unos 417 días
const connection = postgres(process.env.DATABASE_URL!, { max: 1 });

afterEach(() => cleanCustomers());
afterAll(() => connection.end());

/** Una cuenta con la fecha de alta y el estado que haga falta. */
async function createAccount({
  daysAgo,
  confirmed = false,
  invited = false,
}: {
  daysAgo: number;
  confirmed?: boolean;
  invited?: boolean;
}): Promise<string> {
  const { userId } = await createCustomer();
  await db.execute(sql`
    UPDATE auth.users
       SET created_at = now() - make_interval(days => ${daysAgo}),
           email_confirmed_at = CASE WHEN ${confirmed} THEN now() END,
           invited_at = CASE WHEN ${invited} THEN now() END
     WHERE id = ${userId}`);
  return userId;
}

async function exists(
  userId: string,
): Promise<{ account: boolean; profile: boolean }> {
  const [row] = await db.execute<{ account: boolean; profile: boolean }>(sql`
    SELECT EXISTS (SELECT 1 FROM auth.users WHERE id = ${userId}) AS account,
           EXISTS (SELECT 1 FROM user_profiles WHERE id = ${userId}) AS profile`);
  return row;
}

describe("cleanUnverifiedAccounts", () => {
  test("borra la vieja sin verificar, con su perfil, y nada más", async () => {
    const old = await createAccount({ daysAgo: 500 });
    const newPassword = await createAccount({ daysAgo: 300 });
    const confirmed = await createAccount({ daysAgo: 500, confirmed: true });
    const invited = await createAccount({ daysAgo: 500, invited: true });

    const withOrder = await createAccount({ daysAgo: 500 });
    await db.execute(sql`
      INSERT INTO orders
        (user_id, origin, status, customer_name, customer_phone, total)
      VALUES (${withOrder}, 'web', 'cancelada', 'Compradora', '+5491155550000',
              '0.00')`);

    const deleted = await cleanUnverifiedAccounts(connection, {
      hours: HOURS,
    });

    expect(deleted).toBe(1);
    expect(await exists(old)).toEqual({ account: false, profile: false });
    for (const kept of [newPassword, confirmed, invited, withOrder]) {
      expect(await exists(kept)).toEqual({ account: true, profile: true });
    }
  });

  test("corrida dos veces seguidas, la segunda no borra nada", async () => {
    await createAccount({ daysAgo: 500 });

    expect(await cleanUnverifiedAccounts(connection, { hours: HOURS })).toBe(1);
    expect(await cleanUnverifiedAccounts(connection, { hours: HOURS })).toBe(0);
  });
});
