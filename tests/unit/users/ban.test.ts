import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test, vi } from "vitest";

import { db } from "@/db";
import { readErrors } from "@/lib/form";
import { createServiceClient } from "@/lib/supabase/service";
import { cleanCatalog, createVariant } from "@/tests/support/catalog";
import { cleanCustomers, createCustomer } from "@/tests/support/customers";
import { TEST_CAPTCHA } from "@/tests/support/captcha";
import { cleanOrders, createActiveOrder } from "@/tests/support/orders";

/**
 * RF-27 · TS §5.3, §13.5. Habla con el GoTrue del stack local: el bloqueo
 * vive en `user_profiles` y en `auth.users`, y lo que se rompe en silencio es
 * que se desincronicen.
 */

const session = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@/lib/session", () => ({
  getSession: async () => session.current,
  // La cuenta sin perfil se prueba en `security/action-without-profile.test.ts`.
  getIdentity: async () => null,
}));
vi.mock("@sentry/nextjs", () => ({ captureException: () => undefined }));
vi.mock("next/cache", () => ({ refresh: () => undefined }));
vi.mock("next/navigation", () => ({ redirect: () => undefined }));

/** El cliente del servidor sin cookies: `cookies()` no existe fuera de un pedido. */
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

const { banAccount, unbanAccount } =
  await import("@/modules/users/admin/actions");
const { readAdminUser } = await import("@/modules/users/admin/queries");
const { isAccessBlocked } = await import("@/modules/users/access");
const { signInUser } = await import("@/modules/users/actions");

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
      closedAt: null,
    },
  };
}

/** Lo que se crea por GoTrue se borra por las dos puntas. */
const realAccounts: string[] = [];

afterEach(async () => {
  session.current = null;
  const service = createServiceClient();
  for (const id of realAccounts.splice(0)) {
    await db.execute(sql`DELETE FROM orders WHERE user_id = ${id}`);
    await db.execute(sql`DELETE FROM user_profiles WHERE id = ${id}`);
    await service.auth.admin.deleteUser(id);
  }
  await cleanOrders();
  await cleanCustomers();
  await cleanCatalog();
});

const PASSWORD = "bloqueo-12345678";

/** Una cuenta con identidad de GoTrue y contraseña, para probar el ingreso. */
async function createRealAccount(): Promise<{ id: string; email: string }> {
  const email = `bloqueo-${randomUUID().slice(0, 8)}@ejemplo.test`;
  const { data, error } = await createServiceClient().auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
  });

  if (error || !data.user) throw error ?? new Error("no se creó la identidad");
  realAccounts.push(data.user.id);

  await db.execute(sql`
    INSERT INTO user_profiles (id, first_name, last_name, email, phone)
    VALUES (${data.user.id}, 'Rosa', 'Pereyra', ${email}, '+5491155550000')`);

  return { id: data.user.id, email };
}

async function readBan(id: string) {
  const [row] = await db.execute<{
    banned: boolean;
    reason: string | null;
    date: string | null;
    author: string | null;
  }>(sql`
    SELECT is_banned  AS banned,
           ban_reason AS reason,
           banned_at  AS date,
           banned_by  AS author
      FROM user_profiles WHERE id = ${id}`);
  return row;
}

async function readHistory(id: string) {
  return [
    ...(await db.execute<{
      event: string;
      reason: string | null;
      author: string | null;
    }>(sql`
      SELECT event, reason, actor_user_id AS author
        FROM user_status_history
       WHERE user_id = ${id}
       ORDER BY created_at DESC`)),
  ];
}

async function bannedInAuth(id: string): Promise<boolean> {
  const { data } = await createServiceClient().auth.admin.getUserById(id);
  const to = (data.user as { banned_until?: string } | null)?.banned_until;
  return Boolean(to && new Date(to) > new Date());
}

describe("quién puede bloquear", () => {
  test("sin sesión y como comprador, no", async () => {
    const other = await createCustomer();

    expect(
      await banAccount({ id: other.userId, reason: "Probando" }),
    ).toMatchObject({ ok: false, code: "FORBIDDEN" });

    asSession(other.userId, "customer");
    expect(
      await banAccount({ id: other.userId, reason: "Probando" }),
    ).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect(await unbanAccount({ id: other.userId })).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
    });
  });

  test("no puede bloquearse a sí misma (RF-26)", async () => {
    const ana = await createCustomer();
    asSession(ana.userId, "admin");

    // Es el clic que la deja afuera del panel en la pantalla siguiente.
    expect(
      await banAccount({ id: ana.userId, reason: "Me voy" }),
    ).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect((await readBan(ana.userId)).banned).toBe(false);
  });

  test("a la última administradora tampoco", async () => {
    // La regla habla de CUÁNTAS QUEDAN: se deja una sola en toda la base y las
    // demás vuelven a su rol al terminar, o la base local queda sin ninguna.
    const previous = await db.execute<{ id: string }>(sql`
      SELECT id FROM user_profiles WHERE role = 'admin'`);

    try {
      await db.execute(sql`
        UPDATE user_profiles SET role = 'customer' WHERE role = 'admin'`);

      const ana = await createCustomer();
      const single = await createCustomer();
      await db.execute(sql`
        UPDATE user_profiles SET role = 'admin' WHERE id = ${single.userId}`);
      asSession(ana.userId, "admin");

      const r = await banAccount({ id: single.userId, reason: "Probando" });
      expect(r).toMatchObject({ ok: false, code: "VALIDATION" });
      expect(r).toMatchObject({ message: expect.stringContaining("única") });
      expect((await readBan(single.userId)).banned).toBe(false);
    } finally {
      for (const p of previous) {
        await db.execute(sql`
          UPDATE user_profiles SET role = 'admin' WHERE id = ${p.id}`);
      }
    }
  });

  test("un id que no existe no encuentra nada", async () => {
    const ana = await createCustomer();
    asSession(ana.userId, "admin");

    expect(
      await banAccount({ id: randomUUID(), reason: "Probando" }),
    ).toMatchObject({ ok: false, code: "NOT_FOUND" });
    expect(await unbanAccount({ id: randomUUID() })).toMatchObject({
      ok: false,
      code: "NOT_FOUND",
    });
  });
});

describe("el motivo es obligatorio (RF-27)", () => {
  test("vacío o en blanco se contesta en el campo", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    asSession(ana.userId, "admin");

    for (const reason of ["", "   "]) {
      const r = await banAccount({ id: other.userId, reason });
      expect(r).toMatchObject({ ok: false, code: "VALIDATION" });
      // Va al campo y no como un fallo general: es lo que la pantalla marca.
      expect(
        r.ok === false && readErrors<"reason">(r).fields.reason,
      ).toBeTruthy();
    }

    expect((await readBan(other.userId)).banned).toBe(false);
  });

  test("se guarda recortado", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    asSession(ana.userId, "admin");

    await banAccount({ id: other.userId, reason: "  Pagos rebotados  " });
    expect((await readBan(other.userId)).reason).toBe("Pagos rebotados");
  });
});

describe("bloquear (RF-27)", () => {
  test("marca el perfil con motivo, fecha y autor, y deja su fila", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    asSession(ana.userId, "admin");

    const r = await banAccount({
      id: other.userId,
      reason: "Se llevó mercadería sin pagar",
    });
    expect(r).toMatchObject({ ok: true, data: { banned: true } });

    const profile = await readBan(other.userId);
    expect(profile.banned).toBe(true);
    expect(profile.reason).toBe("Se llevó mercadería sin pagar");
    expect(profile.date).not.toBeNull();
    expect(profile.author).toBe(ana.userId);

    // §5.3: la fila del historial es lo que sobrevive al desbloqueo.
    expect(await readHistory(other.userId)).toEqual([
      {
        event: "bloqueo",
        reason: "Se llevó mercadería sin pagar",
        author: ana.userId,
      },
    ]);
  });

  test("bloquear lo ya bloqueado no escribe una segunda fila", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    asSession(ana.userId, "admin");

    await banAccount({ id: other.userId, reason: "El primero" });
    const r = await banAccount({ id: other.userId, reason: "El segundo" });

    // El doble clic y las dos pestañas. Una segunda fila contaría un bloqueo
    // que no ocurrió, y el motivo que vale es el primero.
    expect(r).toMatchObject({ ok: true, data: { banned: false } });
    expect(await readHistory(other.userId)).toHaveLength(1);
    expect((await readBan(other.userId)).reason).toBe("El primero");
  });

  test("no toca sus órdenes activas", async () => {
    const ana = await createCustomer();
    const customer = await createCustomer();
    asSession(ana.userId, "admin");

    const { variantId } = await createVariant({ total: 10 });
    const { orderId } = await createActiveOrder([{ variantId, quantity: 2 }]);
    await db.execute(sql`
      UPDATE orders SET user_id = ${customer.userId} WHERE id = ${orderId}`);

    await banAccount({ id: customer.userId, reason: "Probando" });

    // RF-27: «el bloqueo no elimina ni altera sus órdenes; las activas siguen
    // su curso normal». Lo que se le debe entregar, se le entrega.
    const [order] = await db.execute<{ status: string }>(sql`
      SELECT status FROM orders WHERE id = ${orderId}`);
    expect(order.status).toBe("activa");
  });
});

describe("desbloquear (RF-27)", () => {
  test("limpia las cuatro columnas y deja su propia fila", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    asSession(ana.userId, "admin");

    await banAccount({ id: other.userId, reason: "Un malentendido" });
    expect(await unbanAccount({ id: other.userId })).toMatchObject({
      ok: true,
      data: { unbanned: true },
    });

    expect(await readBan(other.userId)).toEqual({
      banned: false,
      reason: null,
      date: null,
      author: null,
    });

    // El registro que RF-27 pide: sin la tabla, nada diría que el bloqueo existió.
    const statusHistory = await readHistory(other.userId);
    expect(statusHistory).toHaveLength(2);
    expect(statusHistory[0]).toEqual({
      event: "desbloqueo",
      reason: null,
      author: ana.userId,
    });
    expect(statusHistory[1].event).toBe("bloqueo");
  });

  test("desbloquear lo que no estaba bloqueado no hace nada", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    asSession(ana.userId, "admin");

    expect(await unbanAccount({ id: other.userId })).toMatchObject({
      ok: true,
      data: { unbanned: false },
    });
    expect(await readHistory(other.userId)).toHaveLength(0);
  });
});

describe("las dos capas quedan sincronizadas (§13.5)", () => {
  test("bloquear marca también Supabase Auth, y desbloquear lo revierte", async () => {
    const ana = await createCustomer();
    const account = await createRealAccount();
    asSession(ana.userId, "admin");

    expect(await bannedInAuth(account.id)).toBe(false);

    const r = await banAccount({ id: account.id, reason: "Probando" });
    expect(r).toMatchObject({ ok: true, data: { authError: null } });
    expect(await bannedInAuth(account.id)).toBe(true);

    const d = await unbanAccount({ id: account.id });
    expect(d).toMatchObject({ ok: true, data: { authError: null } });
    expect(await bannedInAuth(account.id)).toBe(false);
  });

  test("bloqueada no puede entrar, y lo que lee es el motivo registrado", async () => {
    const ana = await createCustomer();
    const account = await createRealAccount();
    asSession(ana.userId, "admin");

    // Antes del bloqueo entra sin problema: si no, lo de abajo no probaría
    // nada sobre el bloqueo.
    expect(
      await signInUser({
        email: account.email,
        password: PASSWORD,
        captcha: TEST_CAPTCHA,
      }),
    ).toMatchObject({ ok: true });

    await banAccount({ id: account.id, reason: "Pagos rebotados" });

    const r = await signInUser({
      email: account.email,
      password: PASSWORD,
      captcha: TEST_CAPTCHA,
    });
    expect(r).toMatchObject({ ok: false, code: "USER_BANNED" });
    // Es el criterio de RF-27: no alcanza con negar el acceso, hay que decir
    // por qué. El texto sale de `ban_reason`, que GoTrue no guarda.
    expect(r.ok === false && r.details?.reason).toBe("Pagos rebotados");

    // Con otra contraseña, ni que está bloqueada ni el motivo. GoTrue
    // contesta `user_banned` igual, así que esto es la aplicación.
    const foreignOrder = await signInUser({
      email: account.email,
      password: "otra-cosa",
      captcha: TEST_CAPTCHA,
    });
    expect(foreignOrder).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(JSON.stringify(foreignOrder)).not.toContain("Pagos rebotados");

    await unbanAccount({ id: account.id });
    expect(
      await signInUser({
        email: account.email,
        password: PASSWORD,
        captcha: TEST_CAPTCHA,
      }),
    ).toMatchObject({ ok: true });
  });
});

describe("la sesión que ya estaba abierta (RF-27, §13.3)", () => {
  test("`tieneElAccesoCortado` es lo que la guardia de ruta consulta", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    asSession(ana.userId, "admin");

    // El proxy no puede confiar en el token: se verifica localmente y sigue
    // valiendo hasta que vence. Esta lectura es la que cierra esa hora.
    expect(await isAccessBlocked(other.userId)).toBe(false);

    await banAccount({ id: other.userId, reason: "Probando" });
    expect(await isAccessBlocked(other.userId)).toBe(true);

    await unbanAccount({ id: other.userId });
    expect(await isAccessBlocked(other.userId)).toBe(false);
  });

  test("un id que no existe no está bloqueado", async () => {
    expect(await isAccessBlocked(randomUUID())).toBe(false);
  });
});

describe("lo que la ficha lee", () => {
  test("trae el bloqueo vigente con su autor y el historial entero", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    asSession(ana.userId, "admin");

    await banAccount({ id: other.userId, reason: "La primera vez" });
    await unbanAccount({ id: other.userId });
    await banAccount({ id: other.userId, reason: "La segunda vez" });

    const productDetail = await readAdminUser(other.userId);
    expect(productDetail).not.toBeNull();
    expect(productDetail!.banned).toBe(true);
    expect(productDetail!.banReason).toBe("La segunda vez");
    // El nombre y no el id: es lo que la pantalla muestra.
    expect(productDetail!.bannedBy).toContain("Compradora");

    // Del más nuevo al más viejo, que es como se lee.
    expect(productDetail!.statusHistory.map((m) => m.event)).toEqual([
      "bloqueo",
      "desbloqueo",
      "bloqueo",
    ]);
    expect(productDetail!.statusHistory[0].reason).toBe("La segunda vez");
    expect(productDetail!.statusHistory[2].reason).toBe("La primera vez");
    expect(productDetail!.statusHistory[0].author).toContain("Compradora");
  });

  test("sin bloqueos el historial viene vacío, no nulo", async () => {
    const other = await createCustomer();
    const productDetail = await readAdminUser(other.userId);
    expect(productDetail!.statusHistory).toEqual([]);
  });
});
