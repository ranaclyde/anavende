import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test, vi } from "vitest";

import { db } from "@/db";
import { createServiceClient } from "@/lib/supabase/service";
import { limpiarCompradores, unComprador } from "@/tests/apoyo/compradores";
import { CAPTCHA_DE_PRUEBA } from "@/tests/apoyo/captcha";
import { existe, jpeg } from "@/tests/apoyo/imagenes";

/**
 * RF-34, RF-26, RN-13 · TS §13.5b. Habla con el GoTrue del stack local: lo
 * que se rompe en silencio es que `user_profiles` y `auth.users` se
 * desincronicen, y el mensaje distinto del bloqueo solo se ve con un ingreso
 * de verdad, porque GoTrue contesta `user_banned` para las dos cosas.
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
    await db.execute(sql`DELETE FROM user_profiles WHERE id = ${id}`);
    await servicio.auth.admin.deleteUser(id);
  }
  await limpiarCompradores();
});

const CONTRASENA = "baja-12345678";

/** Una cuenta con identidad de GoTrue y contraseña, para probar el ingreso. */
async function unaCuentaDeVerdad(): Promise<{ id: string; email: string }> {
  const email = `baja-${randomUUID().slice(0, 8)}@ejemplo.test`;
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

async function laBaja(id: string) {
  const [fila] = await db.execute<{
    pedidaEl: string | null;
    motivo: string | null;
    ejecutadaEl: string | null;
    autor: string | null;
  }>(sql`
    SELECT closure_requested_at AS "pedidaEl",
           closure_reason       AS motivo,
           closed_at            AS "ejecutadaEl",
           closed_by            AS autor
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

async function cerradoEnAuth(id: string): Promise<boolean> {
  const { data } = await createServiceClient().auth.admin.getUserById(id);
  const hasta = (data.user as { banned_until?: string } | null)?.banned_until;
  return Boolean(hasta && new Date(hasta) > new Date());
}

describe("quién puede ejecutarla", () => {
  test("sin sesión y como comprador, no", async () => {
    const otro = await unComprador();
    await requestAccountClosure(otro.userId, "Ya no compro por acá");

    expect(await executeAccountClosure({ id: otro.userId })).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
    });

    comoSesion(otro.userId, "customer");
    expect(await executeAccountClosure({ id: otro.userId })).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
    });
    expect(await revertAccountClosure({ id: otro.userId })).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
    });

    expect((await laBaja(otro.userId)).ejecutadaEl).toBeNull();
  });
});

describe("ejecutar la baja (RF-34)", () => {
  test("sin pedido no se ejecuta: la baja la pide la persona", async () => {
    const ana = await unComprador();
    const otro = await unComprador();
    comoSesion(ana.userId, "admin");

    // Acá no se da de baja a nadie: para sacar a alguien está el bloqueo (RF-27).
    expect(await executeAccountClosure({ id: otro.userId })).toMatchObject({
      ok: false,
      code: "INVALID_ORDER_STATE",
    });
    expect((await laBaja(otro.userId)).ejecutadaEl).toBeNull();
    expect(await elHistorial(otro.userId)).toHaveLength(0);
  });

  test("deja quién y cuándo, y el motivo del comprador en el historial", async () => {
    const ana = await unComprador();
    const otro = await unComprador();
    comoSesion(ana.userId, "admin");

    await requestAccountClosure(otro.userId, "Me mudé al exterior");
    expect(await executeAccountClosure({ id: otro.userId })).toMatchObject({
      ok: true,
      data: { executed: true },
    });

    const baja = await laBaja(otro.userId);
    expect(baja.ejecutadaEl).not.toBeNull();
    expect(baja.autor).toBe(ana.userId);
    // El pedido no se borra al ejecutarlo: es lo que contesta por qué esa
    // cuenta ya no está.
    expect(baja.motivo).toBe("Me mudé al exterior");

    // Y el motivo que queda registrado es el de la persona, no uno inventado
    // por quien apretó el botón.
    expect(await elHistorial(otro.userId)).toEqual([
      { evento: "baja", motivo: "Me mudé al exterior", autor: ana.userId },
    ]);
  });

  // La foto es un dato personal: se va con la baja, el archivo también.
  test("se lleva la foto de perfil, de la base y de Storage", async () => {
    const ana = await unComprador();
    const otro = await unComprador();
    comoSesion(ana.userId, "admin");

    const { avatarKey } = await publishAvatar({
      userId: otro.userId,
      file: await jpeg(600, 800),
    });
    const archivo = fileKey(avatarKey, AVATAR_SIZES[0].suffix);
    expect(await existe(archivo)).toBe(true);

    await requestAccountClosure(otro.userId, "Chau");
    await executeAccountClosure({ id: otro.userId });

    const [fila] = await db.execute<{ foto: string | null }>(sql`
      SELECT avatar_key AS foto FROM user_profiles WHERE id = ${otro.userId}`);
    expect(fila.foto).toBeNull();
    expect(await existe(archivo)).toBe(false);

    // Revertir no la trae de vuelta: vuelve con su blobatar.
    await revertAccountClosure({ id: otro.userId });
    const [despues] = await db.execute<{ foto: string | null }>(sql`
      SELECT avatar_key AS foto FROM user_profiles WHERE id = ${otro.userId}`);
    expect(despues.foto).toBeNull();
  });

  test("ejecutarla dos veces no escribe dos veces", async () => {
    const ana = await unComprador();
    const otro = await unComprador();
    comoSesion(ana.userId, "admin");

    await requestAccountClosure(otro.userId, "Chau");
    await executeAccountClosure({ id: otro.userId });
    const r = await executeAccountClosure({ id: otro.userId });

    // El doble clic y las dos pestañas, igual que en el bloqueo.
    expect(r).toMatchObject({ ok: true, data: { executed: false } });
    expect(await elHistorial(otro.userId)).toHaveLength(1);
  });

  test("deja de contarse como pendiente", async () => {
    const ana = await unComprador();
    const otro = await unComprador();
    comoSesion(ana.userId, "admin");

    const antes = await countPendingClosures();
    await requestAccountClosure(otro.userId, "Chau");
    expect(await countPendingClosures()).toBe(antes + 1);

    // Ejecutada deja de ser trabajo por hacer: si siguiera contándose, el
    // inicio del panel avisaría para siempre de algo ya resuelto.
    await executeAccountClosure({ id: otro.userId });
    expect(await countPendingClosures()).toBe(antes);
  });

  test("una cuenta dada de baja no se bloquea encima", async () => {
    const ana = await unComprador();
    const otro = await unComprador();
    comoSesion(ana.userId, "admin");

    await requestAccountClosure(otro.userId, "Chau");
    await executeAccountClosure({ id: otro.userId });

    // Las dos marcas juntas dejarían a la pantalla de ingreso eligiendo cuál
    // de los dos mensajes da (RN-13). Que no se crucen es más barato.
    expect(
      await banAccount({ id: otro.userId, reason: "Por las dudas" }),
    ).toMatchObject({ ok: false, code: "VALIDATION" });
  });
});

describe("el comprador ya no la deshace (RF-34)", () => {
  test("retirar el pedido no revierte una baja ejecutada", async () => {
    const ana = await unComprador();
    const otro = await unComprador();
    comoSesion(ana.userId, "admin");

    await requestAccountClosure(otro.userId, "Chau");
    await executeAccountClosure({ id: otro.userId });

    // Sin la condición del `WHERE`, quien fue dado de baja se reabriría la
    // cuenta solo: es la única acción de comprador que el envoltorio deja
    // pasar con la baja puesta. Volver se le pide a la administradora.
    expect(await withdrawClosure(otro.userId)).toEqual({ withdrawn: false });
    expect((await laBaja(otro.userId)).ejecutadaEl).not.toBeNull();
  });
});

describe("revertirla (RF-34)", () => {
  test("limpia la ejecución y el pedido, y deja su propia fila", async () => {
    const ana = await unComprador();
    const otro = await unComprador();
    comoSesion(ana.userId, "admin");

    await requestAccountClosure(otro.userId, "Me mudé al exterior");
    await executeAccountClosure({ id: otro.userId });
    expect(await revertAccountClosure({ id: otro.userId })).toMatchObject({
      ok: true,
      data: { reverted: true },
    });

    // Vuelve entera: dejarle el pedido puesto la devolvería a solo lectura,
    // que es un estado que nadie eligió.
    expect(await laBaja(otro.userId)).toEqual({
      pedidaEl: null,
      motivo: null,
      ejecutadaEl: null,
      autor: null,
    });

    // Y acá está lo único que queda de que la baja existió.
    const historial = await elHistorial(otro.userId);
    expect(historial).toHaveLength(2);
    expect(historial[0]).toEqual({
      evento: "reversion_de_baja",
      motivo: null,
      autor: ana.userId,
    });
    expect(historial[1].evento).toBe("baja");
  });

  test("no se borró nada: sus direcciones y su carrito siguen ahí", async () => {
    const ana = await unComprador();
    const otro = await unComprador();
    comoSesion(ana.userId, "admin");

    await requestAccountClosure(otro.userId, "Chau");
    await executeAccountClosure({ id: otro.userId });
    await revertAccountClosure({ id: otro.userId });

    // RF-34: «vuelve con su historial, sus direcciones y sus favoritos
    // intactos». La baja es una marca, y sacarla alcanza (§5.6).
    const [conteo] = await db.execute<{
      direcciones: number;
      carritos: number;
    }>(sql`
      SELECT (SELECT count(*)::int FROM addresses WHERE user_id = ${otro.userId})
               AS direcciones,
             (SELECT count(*)::int FROM carts     WHERE user_id = ${otro.userId})
               AS carritos`);
    expect(conteo).toEqual({ direcciones: 1, carritos: 1 });
  });

  test("revertir lo que no estaba dado de baja no hace nada", async () => {
    const ana = await unComprador();
    const otro = await unComprador();
    comoSesion(ana.userId, "admin");

    expect(await revertAccountClosure({ id: otro.userId })).toMatchObject({
      ok: true,
      data: { reverted: false },
    });
    expect(await elHistorial(otro.userId)).toHaveLength(0);
  });
});

describe("las dos capas quedan sincronizadas (§13.5b)", () => {
  test("ejecutar marca también Supabase Auth, y revertir lo levanta", async () => {
    const ana = await unComprador();
    const cuenta = await unaCuentaDeVerdad();
    comoSesion(ana.userId, "admin");

    await requestAccountClosure(cuenta.id, "Chau");
    expect(await cerradoEnAuth(cuenta.id)).toBe(false);

    const r = await executeAccountClosure({ id: cuenta.id });
    expect(r).toMatchObject({ ok: true, data: { authError: null } });
    expect(await cerradoEnAuth(cuenta.id)).toBe(true);

    const v = await revertAccountClosure({ id: cuenta.id });
    expect(v).toMatchObject({ ok: true, data: { authError: null } });
    expect(await cerradoEnAuth(cuenta.id)).toBe(false);
  });

  test("dada de baja no entra, y LEE ALGO DISTINTO del bloqueo (RN-13)", async () => {
    const ana = await unComprador();
    const cuenta = await unaCuentaDeVerdad();
    comoSesion(ana.userId, "admin");

    expect(
      await signInUser({
        email: cuenta.email,
        password: CONTRASENA,
        captcha: CAPTCHA_DE_PRUEBA,
      }),
    ).toMatchObject({ ok: true });

    await requestAccountClosure(cuenta.id, "Ya no compro por acá");
    await executeAccountClosure({ id: cuenta.id });

    // Para GoTrue esto es `user_banned`, el MISMO código que un bloqueo: quién
    // es cada uno lo decide nuestra capa mirando el perfil. Sin eso, a quien
    // se fue por su cuenta le diríamos que lo bloquearon.
    const r = await signInUser({
      email: cuenta.email,
      password: CONTRASENA,
      captcha: CAPTCHA_DE_PRUEBA,
    });
    expect(r).toMatchObject({ ok: false, code: "ACCOUNT_CLOSED" });
    expect(r.ok === false && r.code).not.toBe("USER_BANNED");
    // La fecha de la baja, solo con la contraseña correcta.
    expect(
      await signInUser({
        email: cuenta.email,
        password: "otra-cosa",
        captcha: CAPTCHA_DE_PRUEBA,
      }),
    ).toMatchObject({ ok: false, code: "VALIDATION" });

    await revertAccountClosure({ id: cuenta.id });
    expect(
      await signInUser({
        email: cuenta.email,
        password: CONTRASENA,
        captcha: CAPTCHA_DE_PRUEBA,
      }),
    ).toMatchObject({ ok: true });
  });

  test("la guardia de ruta le corta la sesión que ya tenía", async () => {
    const ana = await unComprador();
    const otro = await unComprador();
    comoSesion(ana.userId, "admin");

    await requestAccountClosure(otro.userId, "Chau");
    // Con la baja sólo pedida sigue entrando: la cuenta es de solo lectura,
    // no está cerrada.
    expect(await isAccessBlocked(otro.userId)).toBe(false);

    await executeAccountClosure({ id: otro.userId });
    expect(await isAccessBlocked(otro.userId)).toBe(true);

    await revertAccountClosure({ id: otro.userId });
    expect(await isAccessBlocked(otro.userId)).toBe(false);
  });
});

describe("lo que el panel lee (RF-26)", () => {
  test("la ficha distingue pedida de ejecutada", async () => {
    const ana = await unComprador();
    const otro = await unComprador();
    comoSesion(ana.userId, "admin");

    await requestAccountClosure(otro.userId, "Me mudé al exterior");
    const pedida = await readAdminUser(otro.userId);
    expect(pedida).toMatchObject({
      closureRequested: true,
      closed: false,
      closureReason: "Me mudé al exterior",
      closedAt: null,
    });

    await executeAccountClosure({ id: otro.userId });
    const ejecutada = await readAdminUser(otro.userId);
    // Las dos etiquetas no se muestran juntas.
    expect(ejecutada).toMatchObject({ closureRequested: false, closed: true });
    expect(ejecutada?.closedAt).not.toBeNull();
    expect(ejecutada?.closedBy).toBe((await readAdminUser(ana.userId))?.name);
  });

  test("el filtro por estado separa los tres, y el pendiente aparte", async () => {
    const ana = await unComprador();
    const pide = await unComprador();
    const seFue = await unComprador();
    comoSesion(ana.userId, "admin");

    await requestAccountClosure(pide.userId, "Chau");
    await requestAccountClosure(seFue.userId, "Chau");
    await executeAccountClosure({ id: seFue.userId });

    const ids = async (estado: "activos" | "baja-pedida" | "dados-de-baja") =>
      (await listUsers({ ...EMPTY_FILTERS, status: estado })).users.map(
        (u) => u.id,
      );

    // «Con baja pedida» es a donde lleva el aviso del inicio del panel: la
    // cuenta está activa, en solo lectura, esperando que alguien la atienda.
    expect(await ids("baja-pedida")).toContain(pide.userId);
    expect(await ids("baja-pedida")).not.toContain(seFue.userId);

    const bajas = await ids("dados-de-baja");
    expect(bajas).toContain(seFue.userId);
    expect(bajas).not.toContain(pide.userId);

    const activos = await ids("activos");
    expect(activos).toContain(pide.userId);
    expect(activos).not.toContain(seFue.userId);
  });
});
