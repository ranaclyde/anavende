import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { NextRequest } from "next/server";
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

/**
 * La vuelta de Google crea el perfil ahí mismo, sin pantalla aparte (§13.4).
 * El intercambio del código necesita a Google, así que el cliente del pedido
 * se reemplaza por uno que devuelve la sesión de una cuenta real de GoTrue;
 * la base y la tienda abierta o cerrada son las de verdad.
 */

vi.mock("@sentry/nextjs", () => ({ captureException: () => undefined }));
vi.mock("next/navigation", () => ({
  redirect: () => undefined,
  notFound: () => undefined,
}));

const current = vi.hoisted(() => ({
  user: null as null | {
    id: string;
    email: string;
    created_at: string;
    app_metadata: Record<string, unknown>;
    user_metadata: Record<string, unknown>;
  },
  signedOut: false,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      exchangeCodeForSession: async () => ({
        data: { session: { user: current.user, provider_token: null } },
        error: null,
      }),
      getClaims: async () => ({
        data: current.user
          ? { claims: { sub: current.user.id, email: current.user.email } }
          : null,
      }),
      signOut: async () => {
        current.signedOut = true;
        return { error: null };
      },
    },
  }),
}));

const { GET } = await import("@/app/api/auth/callback/route");
const { forgetMaintenanceSwitch } =
  await import("@/modules/settings/maintenance");
const { WELCOME_COOKIE } = await import("@/lib/welcome");

const created: string[] = [];
let previous: boolean | null = null;

async function shop(closed: boolean) {
  await db.execute(
    sql`UPDATE site_settings SET maintenance_mode = ${closed} WHERE id = 1`,
  );
  forgetMaintenanceSwitch();
}

/** Como la deja GoTrue al volver de Google: identidad sin perfil. */
async function googleIdentity(fullName: string) {
  const email = `vuelta-${randomUUID().slice(0, 8)}@ejemplo.test`;
  const { data, error } = await createServiceClient().auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error) throw error;
  created.push(data.user.id);
  current.user = {
    id: data.user.id,
    email,
    created_at: data.user.created_at,
    app_metadata: { provider: "google" },
    user_metadata: { full_name: fullName },
  };
  return data.user.id;
}

function comeBack(volver = "/productos/un-mouse") {
  return GET(
    new NextRequest(
      `http://localhost:3000/api/auth/callback?code=abc&volver=${encodeURIComponent(volver)}`,
    ),
  );
}

beforeAll(async () => {
  const [row] = await db.execute<{ closed: boolean }>(sql`
    SELECT maintenance_mode AS closed FROM site_settings WHERE id = 1`);
  previous = row?.closed ?? null;
});

beforeEach(async () => {
  current.user = null;
  current.signedOut = false;
  await shop(false);
});

afterAll(async () => {
  if (previous !== null) await shop(previous);
  for (const id of created.splice(0)) {
    await createServiceClient().auth.admin.deleteUser(id);
  }
});

describe("la vuelta de Google", () => {
  test("una cuenta nueva queda con perfil sin teléfono, va a su destino y con la bienvenida", async () => {
    const id = await googleIdentity("Ana Ruiz");

    const response = await comeBack();

    expect(response.status).toBe(307);
    expect(new URL(response.headers.get("location")!).pathname).toBe(
      "/productos/un-mouse",
    );
    expect(response.cookies.get(WELCOME_COOKIE)?.value).toBe("1");
    expect(response.cookies.get(WELCOME_COOKIE)?.httpOnly).toBeFalsy();

    const [row] = await db.execute<{
      first_name: string;
      last_name: string;
      phone: string | null;
    }>(
      sql`SELECT first_name, last_name, phone FROM user_profiles WHERE id = ${id}`,
    );
    expect(row).toEqual({ first_name: "Ana", last_name: "Ruiz", phone: null });
  });

  test("una cuenta que ya tenía perfil entra sin bienvenida", async () => {
    const id = await googleIdentity("Ana Ruiz");
    await db.execute(sql`
      INSERT INTO user_profiles (id, first_name, last_name, email, phone)
      VALUES (${id}, 'Ana', 'Ruiz', ${current.user!.email}, '+5492920000000')`);

    const response = await comeBack();

    expect(response.cookies.get(WELCOME_COOKIE)).toBeUndefined();
    expect(new URL(response.headers.get("location")!).pathname).toBe(
      "/productos/un-mouse",
    );
  });

  test("con la tienda cerrada no crea el perfil", async () => {
    const id = await googleIdentity("Ana Ruiz");
    await shop(true);

    const response = await comeBack();

    expect(new URL(response.headers.get("location")!).pathname).toBe(
      "/mantenimiento",
    );
    const rows = await db.execute(
      sql`SELECT 1 FROM user_profiles WHERE id = ${id}`,
    );
    expect(rows).toHaveLength(0);
  });
});
