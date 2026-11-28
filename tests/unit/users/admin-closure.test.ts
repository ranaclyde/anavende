import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test, vi } from "vitest";

import { db } from "@/db";
import { createServiceClient } from "@/lib/supabase/service";
import { cleanCustomers, createCustomer } from "@/tests/support/customers";
import { TEST_CAPTCHA } from "@/tests/support/captcha";
import { exists, jpeg } from "@/tests/support/images";

/**
 * RF-34, RF-26, RN-13 · TS §13.5b. Habla con el GoTrue del stack local: lo
 * que se rompe en silencio es que `user_profiles` y `auth.users` se
 * desincronicen, y el mensaje distinto del bloqueo solo se ve con un ingreso
 * de verdad, porque GoTrue contesta `user_banned` para las dos cosas.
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

const { banAccount, executeAccountClosure, revertAccountClosure } =
  await import("@/modules/users/admin/actions");
const { countPendingClosures, requestAccountClosure, withdrawClosure } =
  await import("@/modules/users/closure/operations");
const { readAdminUser, listUsers } =
  await import("@/modules/users/admin/queries");
const { EMPTY_FILTERS } = await import("@/modules/users/admin/filters");
const { isAccessBlocked } = await import("@/modules/users/access");
const { signInUser } = await import("@/modules/users/actions");
const { publishAvatar } = await import("@/modules/media/upload");
const { fileKey, AVATAR_SIZES } = await import("@/modules/media/sizes");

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
    await db.execute(sql`DELETE FROM user_profiles WHERE id = ${id}`);
    await service.auth.admin.deleteUser(id);
  }
  await cleanCustomers();
});

const PASSWORD = "baja-12345678";

/** Una cuenta con identidad de GoTrue y contraseña, para probar el ingreso. */
async function createRealAccount(): Promise<{ id: string; email: string }> {
  const email = `baja-${randomUUID().slice(0, 8)}@ejemplo.test`;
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

async function readClosure(id: string) {
  const [row] = await db.execute<{
    requestedOn: string | null;
    reason: string | null;
    executedOn: string | null;
    author: string | null;
  }>(sql`
    SELECT closure_requested_at AS "requestedOn",
           closure_reason       AS reason,
           closed_at            AS "executedOn",
           closed_by            AS author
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

async function closedInAuth(id: string): Promise<boolean> {
  const { data } = await createServiceClient().auth.admin.getUserById(id);
  const to = (data.user as { banned_until?: string } | null)?.banned_until;
  return Boolean(to && new Date(to) > new Date());
}

describe("quién puede ejecutarla", () => {
  test("sin sesión y como comprador, no", async () => {
    const other = await createCustomer();
    await requestAccountClosure(other.userId, "Ya no compro por acá");

    expect(await executeAccountClosure({ id: other.userId })).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
    });

    asSession(other.userId, "customer");
    expect(await executeAccountClosure({ id: other.userId })).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
    });
    expect(await revertAccountClosure({ id: other.userId })).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
    });

    expect((await readClosure(other.userId)).executedOn).toBeNull();
  });
});

describe("ejecutar la baja (RF-34)", () => {
  test("sin pedido no se ejecuta: la baja la pide la persona", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    asSession(ana.userId, "admin");

    // Acá no se da de baja a nadie: para sacar a alguien está el bloqueo (RF-27).
    expect(await executeAccountClosure({ id: other.userId })).toMatchObject({
      ok: false,
      code: "INVALID_ORDER_STATE",
    });
    expect((await readClosure(other.userId)).executedOn).toBeNull();
    expect(await readHistory(other.userId)).toHaveLength(0);
  });

  test("deja quién y cuándo, y el motivo del comprador en el historial", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    asSession(ana.userId, "admin");

    await requestAccountClosure(other.userId, "Me mudé al exterior");
    expect(await executeAccountClosure({ id: other.userId })).toMatchObject({
      ok: true,
      data: { executed: true },
    });

    const closure = await readClosure(other.userId);
    expect(closure.executedOn).not.toBeNull();
    expect(closure.author).toBe(ana.userId);
    // El pedido no se borra al ejecutarlo: es lo que contesta por qué esa
    // cuenta ya no está.
    expect(closure.reason).toBe("Me mudé al exterior");

    // Y el motivo que queda registrado es el de la persona, no uno inventado
    // por quien apretó el botón.
    expect(await readHistory(other.userId)).toEqual([
      { event: "baja", reason: "Me mudé al exterior", author: ana.userId },
    ]);
  });

  // La foto es un dato personal: se va con la baja, el archivo también.
  test("se lleva la foto de perfil, de la base y de Storage", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    asSession(ana.userId, "admin");

    const { avatarKey } = await publishAvatar({
      userId: other.userId,
      file: await jpeg(600, 800),
    });
    const file = fileKey(avatarKey, AVATAR_SIZES[0].suffix);
    expect(await exists(file)).toBe(true);

    await requestAccountClosure(other.userId, "Chau");
    await executeAccountClosure({ id: other.userId });

    const [row] = await db.execute<{ photo: string | null }>(sql`
      SELECT avatar_key AS photo FROM user_profiles WHERE id = ${other.userId}`);
    expect(row.photo).toBeNull();
    expect(await exists(file)).toBe(false);

    // Revertir no la trae de vuelta: vuelve con su blobatar.
    await revertAccountClosure({ id: other.userId });
    const [after] = await db.execute<{ photo: string | null }>(sql`
      SELECT avatar_key AS photo FROM user_profiles WHERE id = ${other.userId}`);
    expect(after.photo).toBeNull();
  });

  test("ejecutarla dos veces no escribe dos veces", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    asSession(ana.userId, "admin");

    await requestAccountClosure(other.userId, "Chau");
    await executeAccountClosure({ id: other.userId });
    const r = await executeAccountClosure({ id: other.userId });

    // El doble clic y las dos pestañas, igual que en el bloqueo.
    expect(r).toMatchObject({ ok: true, data: { executed: false } });
    expect(await readHistory(other.userId)).toHaveLength(1);
  });

  test("deja de contarse como pendiente", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    asSession(ana.userId, "admin");

    const before = await countPendingClosures();
    await requestAccountClosure(other.userId, "Chau");
    expect(await countPendingClosures()).toBe(before + 1);

    // Ejecutada deja de ser trabajo por hacer: si siguiera contándose, el
    // inicio del panel avisaría para siempre de algo ya resuelto.
    await executeAccountClosure({ id: other.userId });
    expect(await countPendingClosures()).toBe(before);
  });

  test("una cuenta dada de baja no se bloquea encima", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    asSession(ana.userId, "admin");

    await requestAccountClosure(other.userId, "Chau");
    await executeAccountClosure({ id: other.userId });

    // Las dos marcas juntas dejarían a la pantalla de ingreso eligiendo cuál
    // de los dos mensajes da (RN-13). Que no se crucen es más barato.
    expect(
      await banAccount({ id: other.userId, reason: "Por las dudas" }),
    ).toMatchObject({ ok: false, code: "VALIDATION" });
  });
});

describe("el comprador ya no la deshace (RF-34)", () => {
  test("retirar el pedido no revierte una baja ejecutada", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    asSession(ana.userId, "admin");

    await requestAccountClosure(other.userId, "Chau");
    await executeAccountClosure({ id: other.userId });

    // Sin la condición del `WHERE`, quien fue dado de baja se reabriría la
    // cuenta solo: es la única acción de comprador que el envoltorio deja
    // pasar con la baja puesta. Volver se le pide a la administradora.
    expect(await withdrawClosure(other.userId)).toEqual({ withdrawn: false });
    expect((await readClosure(other.userId)).executedOn).not.toBeNull();
  });
});

describe("revertirla (RF-34)", () => {
  test("limpia la ejecución y el pedido, y deja su propia fila", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    asSession(ana.userId, "admin");

    await requestAccountClosure(other.userId, "Me mudé al exterior");
    await executeAccountClosure({ id: other.userId });
    expect(await revertAccountClosure({ id: other.userId })).toMatchObject({
      ok: true,
      data: { reverted: true },
    });

    // Vuelve entera: dejarle el pedido puesto la devolvería a solo lectura,
    // que es un estado que nadie eligió.
    expect(await readClosure(other.userId)).toEqual({
      requestedOn: null,
      reason: null,
      executedOn: null,
      author: null,
    });

    // Y acá está lo único que queda de que la baja existió.
    const statusHistory = await readHistory(other.userId);
    expect(statusHistory).toHaveLength(2);
    expect(statusHistory[0]).toEqual({
      event: "reversion_de_baja",
      reason: null,
      author: ana.userId,
    });
    expect(statusHistory[1].event).toBe("baja");
  });

  test("no se borró nada: sus direcciones y su carrito siguen ahí", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    asSession(ana.userId, "admin");

    await requestAccountClosure(other.userId, "Chau");
    await executeAccountClosure({ id: other.userId });
    await revertAccountClosure({ id: other.userId });

    // RF-34: «vuelve con su historial, sus direcciones y sus favoritos
    // intactos». La baja es una marca, y sacarla alcanza (§5.6).
    const [count] = await db.execute<{
      addresses: number;
      carts: number;
    }>(sql`
      SELECT (SELECT count(*)::int FROM addresses WHERE user_id = ${other.userId})
               AS addresses,
             (SELECT count(*)::int FROM carts     WHERE user_id = ${other.userId})
               AS carts`);
    expect(count).toEqual({ addresses: 1, carts: 1 });
  });

  test("revertir lo que no estaba dado de baja no hace nada", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    asSession(ana.userId, "admin");

    expect(await revertAccountClosure({ id: other.userId })).toMatchObject({
      ok: true,
      data: { reverted: false },
    });
    expect(await readHistory(other.userId)).toHaveLength(0);
  });
});

describe("las dos capas quedan sincronizadas (§13.5b)", () => {
  test("ejecutar marca también Supabase Auth, y revertir lo levanta", async () => {
    const ana = await createCustomer();
    const account = await createRealAccount();
    asSession(ana.userId, "admin");

    await requestAccountClosure(account.id, "Chau");
    expect(await closedInAuth(account.id)).toBe(false);

    const r = await executeAccountClosure({ id: account.id });
    expect(r).toMatchObject({ ok: true, data: { authError: null } });
    expect(await closedInAuth(account.id)).toBe(true);

    const v = await revertAccountClosure({ id: account.id });
    expect(v).toMatchObject({ ok: true, data: { authError: null } });
    expect(await closedInAuth(account.id)).toBe(false);
  });

  test("dada de baja no entra, y LEE ALGO DISTINTO del bloqueo (RN-13)", async () => {
    const ana = await createCustomer();
    const account = await createRealAccount();
    asSession(ana.userId, "admin");

    expect(
      await signInUser({
        email: account.email,
        password: PASSWORD,
        captcha: TEST_CAPTCHA,
      }),
    ).toMatchObject({ ok: true });

    await requestAccountClosure(account.id, "Ya no compro por acá");
    await executeAccountClosure({ id: account.id });

    // Para GoTrue esto es `user_banned`, el MISMO código que un bloqueo: quién
    // es cada uno lo decide nuestra capa mirando el perfil. Sin eso, a quien
    // se fue por su cuenta le diríamos que lo bloquearon.
    const r = await signInUser({
      email: account.email,
      password: PASSWORD,
      captcha: TEST_CAPTCHA,
    });
    expect(r).toMatchObject({ ok: false, code: "ACCOUNT_CLOSED" });
    expect(r.ok === false && r.code).not.toBe("USER_BANNED");
    // La fecha de la baja, solo con la contraseña correcta.
    expect(
      await signInUser({
        email: account.email,
        password: "otra-cosa",
        captcha: TEST_CAPTCHA,
      }),
    ).toMatchObject({ ok: false, code: "VALIDATION" });

    await revertAccountClosure({ id: account.id });
    expect(
      await signInUser({
        email: account.email,
        password: PASSWORD,
        captcha: TEST_CAPTCHA,
      }),
    ).toMatchObject({ ok: true });
  });

  test("la guardia de ruta le corta la sesión que ya tenía", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    asSession(ana.userId, "admin");

    await requestAccountClosure(other.userId, "Chau");
    // Con la baja sólo pedida sigue entrando: la cuenta es de solo lectura,
    // no está cerrada.
    expect(await isAccessBlocked(other.userId)).toBe(false);

    await executeAccountClosure({ id: other.userId });
    expect(await isAccessBlocked(other.userId)).toBe(true);

    await revertAccountClosure({ id: other.userId });
    expect(await isAccessBlocked(other.userId)).toBe(false);
  });
});

describe("lo que el panel lee (RF-26)", () => {
  test("la ficha distingue pedida de ejecutada", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    asSession(ana.userId, "admin");

    await requestAccountClosure(other.userId, "Me mudé al exterior");
    const requested = await readAdminUser(other.userId);
    expect(requested).toMatchObject({
      closureRequested: true,
      closed: false,
      closureReason: "Me mudé al exterior",
      closedAt: null,
    });

    await executeAccountClosure({ id: other.userId });
    const executed = await readAdminUser(other.userId);
    // Las dos etiquetas no se muestran juntas.
    expect(executed).toMatchObject({ closureRequested: false, closed: true });
    expect(executed?.closedAt).not.toBeNull();
    expect(executed?.closedBy).toBe((await readAdminUser(ana.userId))?.name);
  });

  test("el filtro por estado separa los tres, y el pendiente aparte", async () => {
    const ana = await createCustomer();
    const requester = await createCustomer();
    const departed = await createCustomer();
    asSession(ana.userId, "admin");

    await requestAccountClosure(requester.userId, "Chau");
    await requestAccountClosure(departed.userId, "Chau");
    await executeAccountClosure({ id: departed.userId });

    const ids = async (state: "activos" | "baja-pedida" | "dados-de-baja") =>
      (await listUsers({ ...EMPTY_FILTERS, status: state })).users.map(
        (u) => u.id,
      );

    // «Con baja pedida» es a donde lleva el aviso del inicio del panel: la
    // cuenta está activa, en solo lectura, esperando que alguien la atienda.
    expect(await ids("baja-pedida")).toContain(requester.userId);
    expect(await ids("baja-pedida")).not.toContain(departed.userId);

    const closures = await ids("dados-de-baja");
    expect(closures).toContain(departed.userId);
    expect(closures).not.toContain(requester.userId);

    const active = await ids("activos");
    expect(active).toContain(requester.userId);
    expect(active).not.toContain(departed.userId);
  });
});
