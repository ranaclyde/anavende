import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test, vi } from "vitest";

import { db } from "@/db";
import { readErrors } from "@/lib/form";
import { createServiceClient } from "@/lib/supabase/service";
import { limpiar, unaVariante } from "@/tests/apoyo/catalogo";
import { limpiarCompradores, unComprador } from "@/tests/apoyo/compradores";
import { CAPTCHA_DE_PRUEBA } from "@/tests/apoyo/captcha";
import { limpiarOrdenes, unaOrdenActiva } from "@/tests/apoyo/ordenes";

/**
 * RF-27 · TS §5.3, §13.5. Habla con el GoTrue del stack local: el bloqueo
 * vive en `user_profiles` y en `auth.users`, y lo que se rompe en silencio es
 * que se desincronicen.
 */

const sesion = vi.hoisted(() => ({ actual: null as unknown }));
vi.mock("@/lib/session", () => ({
  getSession: async () => sesion.actual,
  // La cuenta sin perfil se prueba en `seguridad/accion-sin-perfil.test.ts`.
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

function comoSesion(userId: string, role: "admin" | "customer") {
  sesion.actual = {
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
const deVerdad: string[] = [];

afterEach(async () => {
  sesion.actual = null;
  const servicio = createServiceClient();
  for (const id of deVerdad.splice(0)) {
    await db.execute(sql`DELETE FROM orders WHERE user_id = ${id}`);
    await db.execute(sql`DELETE FROM user_profiles WHERE id = ${id}`);
    await servicio.auth.admin.deleteUser(id);
  }
  await limpiarOrdenes();
  await limpiarCompradores();
  await limpiar();
});

const CONTRASENA = "bloqueo-12345678";

/** Una cuenta con identidad de GoTrue y contraseña, para probar el ingreso. */
async function unaCuentaDeVerdad(): Promise<{ id: string; email: string }> {
  const email = `bloqueo-${randomUUID().slice(0, 8)}@ejemplo.test`;
  const { data, error } = await createServiceClient().auth.admin.createUser({
    email,
    password: CONTRASENA,
    email_confirm: true,
  });

  if (error || !data.user) throw error ?? new Error("no se creó la identidad");
  deVerdad.push(data.user.id);

  await db.execute(sql`
    INSERT INTO user_profiles (id, first_name, last_name, email, phone)
    VALUES (${data.user.id}, 'Rosa', 'Pereyra', ${email}, '+5491155550000')`);

  return { id: data.user.id, email };
}

async function elBloqueo(id: string) {
  const [fila] = await db.execute<{
    bloqueado: boolean;
    motivo: string | null;
    fecha: string | null;
    autor: string | null;
  }>(sql`
    SELECT is_banned  AS bloqueado,
           ban_reason AS motivo,
           banned_at  AS fecha,
           banned_by  AS autor
      FROM user_profiles WHERE id = ${id}`);
  return fila;
}

async function elHistorial(id: string) {
  return [
    ...(await db.execute<{
      evento: string;
      motivo: string | null;
      autor: string | null;
    }>(sql`
      SELECT event AS evento, reason AS motivo, actor_user_id AS autor
        FROM user_status_history
       WHERE user_id = ${id}
       ORDER BY created_at DESC`)),
  ];
}

async function bloqueadoEnAuth(id: string): Promise<boolean> {
  const { data } = await createServiceClient().auth.admin.getUserById(id);
  const hasta = (data.user as { banned_until?: string } | null)?.banned_until;
  return Boolean(hasta && new Date(hasta) > new Date());
}

describe("quién puede bloquear", () => {
  test("sin sesión y como comprador, no", async () => {
    const otro = await unComprador();

    expect(
      await banAccount({ id: otro.userId, reason: "Probando" }),
    ).toMatchObject({ ok: false, code: "FORBIDDEN" });

    comoSesion(otro.userId, "customer");
    expect(
      await banAccount({ id: otro.userId, reason: "Probando" }),
    ).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect(await unbanAccount({ id: otro.userId })).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
    });
  });

  test("no puede bloquearse a sí misma (RF-26)", async () => {
    const ana = await unComprador();
    comoSesion(ana.userId, "admin");

    // Es el clic que la deja afuera del panel en la pantalla siguiente.
    expect(
      await banAccount({ id: ana.userId, reason: "Me voy" }),
    ).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect((await elBloqueo(ana.userId)).bloqueado).toBe(false);
  });

  test("a la última administradora tampoco", async () => {
    // La regla habla de CUÁNTAS QUEDAN: se deja una sola en toda la base y las
    // demás vuelven a su rol al terminar, o la base local queda sin ninguna.
    const previas = await db.execute<{ id: string }>(sql`
      SELECT id FROM user_profiles WHERE role = 'admin'`);

    try {
      await db.execute(sql`
        UPDATE user_profiles SET role = 'customer' WHERE role = 'admin'`);

      const ana = await unComprador();
      const unica = await unComprador();
      await db.execute(sql`
        UPDATE user_profiles SET role = 'admin' WHERE id = ${unica.userId}`);
      comoSesion(ana.userId, "admin");

      const r = await banAccount({ id: unica.userId, reason: "Probando" });
      expect(r).toMatchObject({ ok: false, code: "VALIDATION" });
      expect(r).toMatchObject({ message: expect.stringContaining("única") });
      expect((await elBloqueo(unica.userId)).bloqueado).toBe(false);
    } finally {
      for (const p of previas) {
        await db.execute(sql`
          UPDATE user_profiles SET role = 'admin' WHERE id = ${p.id}`);
      }
    }
  });

  test("un id que no existe no encuentra nada", async () => {
    const ana = await unComprador();
    comoSesion(ana.userId, "admin");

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
    const ana = await unComprador();
    const otro = await unComprador();
    comoSesion(ana.userId, "admin");

    for (const motivo of ["", "   "]) {
      const r = await banAccount({ id: otro.userId, reason: motivo });
      expect(r).toMatchObject({ ok: false, code: "VALIDATION" });
      // Va al campo y no como un fallo general: es lo que la pantalla marca.
      expect(
        r.ok === false && readErrors<"reason">(r).fields.reason,
      ).toBeTruthy();
    }

    expect((await elBloqueo(otro.userId)).bloqueado).toBe(false);
  });

  test("se guarda recortado", async () => {
    const ana = await unComprador();
    const otro = await unComprador();
    comoSesion(ana.userId, "admin");

    await banAccount({ id: otro.userId, reason: "  Pagos rebotados  " });
    expect((await elBloqueo(otro.userId)).motivo).toBe("Pagos rebotados");
  });
});

describe("bloquear (RF-27)", () => {
  test("marca el perfil con motivo, fecha y autor, y deja su fila", async () => {
    const ana = await unComprador();
    const otro = await unComprador();
    comoSesion(ana.userId, "admin");

    const r = await banAccount({
      id: otro.userId,
      reason: "Se llevó mercadería sin pagar",
    });
    expect(r).toMatchObject({ ok: true, data: { banned: true } });

    const perfil = await elBloqueo(otro.userId);
    expect(perfil.bloqueado).toBe(true);
    expect(perfil.motivo).toBe("Se llevó mercadería sin pagar");
    expect(perfil.fecha).not.toBeNull();
    expect(perfil.autor).toBe(ana.userId);

    // §5.3: la fila del historial es lo que sobrevive al desbloqueo.
    expect(await elHistorial(otro.userId)).toEqual([
      {
        evento: "bloqueo",
        motivo: "Se llevó mercadería sin pagar",
        autor: ana.userId,
      },
    ]);
  });

  test("bloquear lo ya bloqueado no escribe una segunda fila", async () => {
    const ana = await unComprador();
    const otro = await unComprador();
    comoSesion(ana.userId, "admin");

    await banAccount({ id: otro.userId, reason: "El primero" });
    const r = await banAccount({ id: otro.userId, reason: "El segundo" });

    // El doble clic y las dos pestañas. Una segunda fila contaría un bloqueo
    // que no ocurrió, y el motivo que vale es el primero.
    expect(r).toMatchObject({ ok: true, data: { banned: false } });
    expect(await elHistorial(otro.userId)).toHaveLength(1);
    expect((await elBloqueo(otro.userId)).motivo).toBe("El primero");
  });

  test("no toca sus órdenes activas", async () => {
    const ana = await unComprador();
    const comprador = await unComprador();
    comoSesion(ana.userId, "admin");

    const { variantId } = await unaVariante({ total: 10 });
    const { orderId } = await unaOrdenActiva([{ variantId, quantity: 2 }]);
    await db.execute(sql`
      UPDATE orders SET user_id = ${comprador.userId} WHERE id = ${orderId}`);

    await banAccount({ id: comprador.userId, reason: "Probando" });

    // RF-27: «el bloqueo no elimina ni altera sus órdenes; las activas siguen
    // su curso normal». Lo que se le debe entregar, se le entrega.
    const [orden] = await db.execute<{ status: string }>(sql`
      SELECT status FROM orders WHERE id = ${orderId}`);
    expect(orden.status).toBe("activa");
  });
});

describe("desbloquear (RF-27)", () => {
  test("limpia las cuatro columnas y deja su propia fila", async () => {
    const ana = await unComprador();
    const otro = await unComprador();
    comoSesion(ana.userId, "admin");

    await banAccount({ id: otro.userId, reason: "Un malentendido" });
    expect(await unbanAccount({ id: otro.userId })).toMatchObject({
      ok: true,
      data: { unbanned: true },
    });

    expect(await elBloqueo(otro.userId)).toEqual({
      bloqueado: false,
      motivo: null,
      fecha: null,
      autor: null,
    });

    // El registro que RF-27 pide: sin la tabla, nada diría que el bloqueo existió.
    const historial = await elHistorial(otro.userId);
    expect(historial).toHaveLength(2);
    expect(historial[0]).toEqual({
      evento: "desbloqueo",
      motivo: null,
      autor: ana.userId,
    });
    expect(historial[1].evento).toBe("bloqueo");
  });

  test("desbloquear lo que no estaba bloqueado no hace nada", async () => {
    const ana = await unComprador();
    const otro = await unComprador();
    comoSesion(ana.userId, "admin");

    expect(await unbanAccount({ id: otro.userId })).toMatchObject({
      ok: true,
      data: { unbanned: false },
    });
    expect(await elHistorial(otro.userId)).toHaveLength(0);
  });
});

describe("las dos capas quedan sincronizadas (§13.5)", () => {
  test("bloquear marca también Supabase Auth, y desbloquear lo revierte", async () => {
    const ana = await unComprador();
    const cuenta = await unaCuentaDeVerdad();
    comoSesion(ana.userId, "admin");

    expect(await bloqueadoEnAuth(cuenta.id)).toBe(false);

    const r = await banAccount({ id: cuenta.id, reason: "Probando" });
    expect(r).toMatchObject({ ok: true, data: { authError: null } });
    expect(await bloqueadoEnAuth(cuenta.id)).toBe(true);

    const d = await unbanAccount({ id: cuenta.id });
    expect(d).toMatchObject({ ok: true, data: { authError: null } });
    expect(await bloqueadoEnAuth(cuenta.id)).toBe(false);
  });

  test("bloqueada no puede entrar, y lo que lee es el motivo registrado", async () => {
    const ana = await unComprador();
    const cuenta = await unaCuentaDeVerdad();
    comoSesion(ana.userId, "admin");

    // Antes del bloqueo entra sin problema: si no, lo de abajo no probaría
    // nada sobre el bloqueo.
    expect(
      await signInUser({
        email: cuenta.email,
        password: CONTRASENA,
        captcha: CAPTCHA_DE_PRUEBA,
      }),
    ).toMatchObject({ ok: true });

    await banAccount({ id: cuenta.id, reason: "Pagos rebotados" });

    const r = await signInUser({
      email: cuenta.email,
      password: CONTRASENA,
      captcha: CAPTCHA_DE_PRUEBA,
    });
    expect(r).toMatchObject({ ok: false, code: "USER_BANNED" });
    // Es el criterio de RF-27: no alcanza con negar el acceso, hay que decir
    // por qué. El texto sale de `ban_reason`, que GoTrue no guarda.
    expect(r.ok === false && r.details?.reason).toBe("Pagos rebotados");

    // Con otra contraseña, ni que está bloqueada ni el motivo. GoTrue
    // contesta `user_banned` igual, así que esto es la aplicación.
    const ajena = await signInUser({
      email: cuenta.email,
      password: "otra-cosa",
      captcha: CAPTCHA_DE_PRUEBA,
    });
    expect(ajena).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(JSON.stringify(ajena)).not.toContain("Pagos rebotados");

    await unbanAccount({ id: cuenta.id });
    expect(
      await signInUser({
        email: cuenta.email,
        password: CONTRASENA,
        captcha: CAPTCHA_DE_PRUEBA,
      }),
    ).toMatchObject({ ok: true });
  });
});

describe("la sesión que ya estaba abierta (RF-27, §13.3)", () => {
  test("`tieneElAccesoCortado` es lo que la guardia de ruta consulta", async () => {
    const ana = await unComprador();
    const otro = await unComprador();
    comoSesion(ana.userId, "admin");

    // El proxy no puede confiar en el token: se verifica localmente y sigue
    // valiendo hasta que vence. Esta lectura es la que cierra esa hora.
    expect(await isAccessBlocked(otro.userId)).toBe(false);

    await banAccount({ id: otro.userId, reason: "Probando" });
    expect(await isAccessBlocked(otro.userId)).toBe(true);

    await unbanAccount({ id: otro.userId });
    expect(await isAccessBlocked(otro.userId)).toBe(false);
  });

  test("un id que no existe no está bloqueado", async () => {
    expect(await isAccessBlocked(randomUUID())).toBe(false);
  });
});

describe("lo que la ficha lee", () => {
  test("trae el bloqueo vigente con su autor y el historial entero", async () => {
    const ana = await unComprador();
    const otro = await unComprador();
    comoSesion(ana.userId, "admin");

    await banAccount({ id: otro.userId, reason: "La primera vez" });
    await unbanAccount({ id: otro.userId });
    await banAccount({ id: otro.userId, reason: "La segunda vez" });

    const ficha = await readAdminUser(otro.userId);
    expect(ficha).not.toBeNull();
    expect(ficha!.banned).toBe(true);
    expect(ficha!.banReason).toBe("La segunda vez");
    // El nombre y no el id: es lo que la pantalla muestra.
    expect(ficha!.bannedBy).toContain("Compradora");

    // Del más nuevo al más viejo, que es como se lee.
    expect(ficha!.statusHistory.map((m) => m.event)).toEqual([
      "bloqueo",
      "desbloqueo",
      "bloqueo",
    ]);
    expect(ficha!.statusHistory[0].reason).toBe("La segunda vez");
    expect(ficha!.statusHistory[2].reason).toBe("La primera vez");
    expect(ficha!.statusHistory[0].author).toContain("Compradora");
  });

  test("sin bloqueos el historial viene vacío, no nulo", async () => {
    const otro = await unComprador();
    const ficha = await readAdminUser(otro.userId);
    expect(ficha!.statusHistory).toEqual([]);
  });
});
