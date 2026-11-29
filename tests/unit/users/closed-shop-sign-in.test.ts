import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";

import { db } from "@/db";
import { createServiceClient } from "@/lib/supabase/service";
import { TEST_CAPTCHA } from "@/tests/support/captcha";

/**
 * Con la tienda cerrada, entrar es solo para administradoras. Contra el
 * GoTrue del stack local: que una contraseña correcta de compradora no deje
 * la sesión abierta solo lo dice GoTrue. La vuelta de Google usa la misma
 * `isShopClosedFor`, pero el intercambio necesita una cuenta real.
 * Escribe el interruptor de verdad y lo repone al terminar.
 */

vi.mock("@sentry/nextjs", () => ({ captureException: () => undefined }));
vi.mock("next/cache", () => ({ refresh: () => undefined }));
vi.mock("next/navigation", () => ({ redirect: () => undefined }));

/** El cliente del servidor sin cookies, por lo mismo que en `ban.test.ts`. */
vi.mock("@/lib/supabase/server", async () => {
  const { createClient } = await import("@supabase/supabase-js");
  return {
    createClient: async () =>
      createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
        { auth: { persistSession: false, autoRefreshToken: false } },
      ),
  };
});

const { signInUser } = await import("@/modules/users/actions");
const { isShopClosedFor, forgetMaintenanceSwitch } =
  await import("@/modules/settings/maintenance");

const PASSWORD = "una-contrasena-de-prueba";
const created: string[] = [];
let previous: boolean | null = null;

async function shop(closed: boolean) {
  await db.execute(
    sql`UPDATE site_settings SET maintenance_mode = ${closed} WHERE id = 1`,
  );
  forgetMaintenanceSwitch();
}

async function createAccount(role: "customer" | "admin") {
  const email = `cerrada-${randomUUID().slice(0, 8)}@ejemplo.test`;
  const { data, error } = await createServiceClient().auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
  });
  if (error) throw error;
  created.push(data.user.id);
  await db.execute(sql`
    INSERT INTO user_profiles (id, first_name, last_name, email, phone, role)
    VALUES (${data.user.id}, 'Rosa', 'Pereyra', ${email}, '+5491155550000', ${role})`);
  return { id: data.user.id, email };
}

const signIn = (email: string) =>
  signInUser({ email, password: PASSWORD, captcha: TEST_CAPTCHA });

beforeAll(async () => {
  const [row] = await db.execute<{ isActive: boolean }>(sql`
    SELECT maintenance_mode AS "isActive" FROM site_settings WHERE id = 1`);
  if (!row)
    throw new Error("El stack local no tiene la configuración guardada.");
  previous = row.isActive;
});

beforeEach(() => shop(false));

afterAll(async () => {
  if (previous !== null) await shop(previous);
  for (const id of created.splice(0)) {
    await createServiceClient().auth.admin.deleteUser(id);
  }
});

describe("isShopClosedFor", () => {
  test("abierta, para nadie", async () => {
    const customer = await createAccount("customer");
    expect(await isShopClosedFor(customer.id)).toBe(false);
  });

  test("cerrada, para la compradora y para una cuenta sin perfil, no para la administradora", async () => {
    const customer = await createAccount("customer");
    const ana = await createAccount("admin");
    await shop(true);

    expect(await isShopClosedFor(customer.id)).toBe(true);
    expect(await isShopClosedFor(ana.id)).toBe(false);
    expect(await isShopClosedFor(randomUUID())).toBe(true);
  });
});

describe("el ingreso con contraseña", () => {
  test("con la tienda abierta, la compradora entra", async () => {
    const customer = await createAccount("customer");
    expect(await signIn(customer.email)).toMatchObject({ ok: true });
  });

  test("con la tienda cerrada, la compradora no entra y se le dice por qué", async () => {
    const customer = await createAccount("customer");
    await shop(true);

    const r = await signIn(customer.email);
    expect(r).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect(r.ok === false && r.message).toBe(
      "El sitio está en mantenimiento. Por favor, intentá de nuevo más tarde.",
    );
  });

  test("con la tienda cerrada, la administradora entra", async () => {
    const ana = await createAccount("admin");
    await shop(true);
    expect(await signIn(ana.email)).toMatchObject({ ok: true });
  });

  test("con la tienda cerrada y la contraseña mal, el mensaje de siempre", async () => {
    const customer = await createAccount("customer");
    await shop(true);

    const r = await signInUser({
      email: customer.email,
      password: "otra-cosa",
      captcha: TEST_CAPTCHA,
    });
    expect(r).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(JSON.stringify(r)).not.toContain("mantenimiento");
  });
});
