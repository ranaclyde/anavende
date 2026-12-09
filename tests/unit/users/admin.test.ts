import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test, vi } from "vitest";

import { db } from "@/db";
import { createServiceClient } from "@/lib/supabase/service";
import { cleanCatalog, createVariant } from "@/tests/support/catalog";
import { cleanCustomers, createCustomer } from "@/tests/support/customers";
import { cleanOrders, createActiveOrder } from "@/tests/support/orders";

/**
 * RF-26 · TS §13.2, §13.4. Habla con el GoTrue del stack local: el alta es
 * una invitación que crea una identidad, y lo que se rompe en silencio es que
 * la identidad y el perfil no queden los dos o ninguno.
 */

const session = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@/lib/session", () => ({
  getSession: async () => session.current,
  // La cuenta sin perfil se prueba en `security/action-without-profile.test.ts`.
  getIdentity: async () => null,
}));
vi.mock("@sentry/nextjs", () => ({ captureException: () => undefined }));
vi.mock("next/cache", () => ({ refresh: () => undefined }));

const { changeRole, createUser, saveUserData, sendPasswordReset } =
  await import("@/modules/users/admin/actions");
const { countAdmins, readAdminUser, listUsers } =
  await import("@/modules/users/admin/queries");
const { EMPTY_FILTERS } = await import("@/modules/users/admin/filters");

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

/** Lo que crea la acción —identidad incluida— se borra por las dos puntas. */
const invited: string[] = [];

async function deleteInvited() {
  const service = createServiceClient();
  for (const id of invited.splice(0)) {
    await db.execute(sql`DELETE FROM user_profiles WHERE id = ${id}`);
    await service.auth.admin.deleteUser(id);
  }
}

afterEach(async () => {
  session.current = null;
  await cleanOrders();
  await deleteInvited();
  await cleanCustomers();
  await cleanCatalog();
});

/** Un email que no puede chocar con otra corrida. */
function randomEmail(): string {
  return `panel-${randomUUID().slice(0, 8)}@ejemplo.test`;
}

const NEW_USER_DATA: {
  firstName: string;
  lastName: string;
  phone: string;
  role: "customer" | "admin";
} = {
  firstName: "Rosa",
  lastName: "Pereyra",
  phone: "11 5555 5555",
  role: "customer",
};

async function invite(extra: Partial<typeof NEW_USER_DATA> = {}) {
  const email = randomEmail();
  const r = await createUser({ ...NEW_USER_DATA, ...extra, email });
  if (r.ok) invited.push(r.data.id);
  return { r, email };
}

async function readProfile(id: string) {
  const [row] = await db.execute<{
    role: string;
    phone: string;
    fullName: string;
    email: string;
  }>(sql`
    SELECT role, phone, full_name AS "fullName", email
      FROM user_profiles WHERE id = ${id}`);
  return row;
}

describe("quién puede administrar cuentas", () => {
  test("sin sesión no se crea, ni se edita, ni se cambia el rol", async () => {
    const other = await createCustomer();

    expect(
      await createUser({ ...NEW_USER_DATA, email: randomEmail() }),
    ).toMatchObject({ ok: false, code: "FORBIDDEN" });

    expect(
      await saveUserData({
        id: other.userId,
        firstName: "Otra",
        lastName: "Persona",
        phone: "11 5555 5555",
      }),
    ).toMatchObject({ ok: false, code: "FORBIDDEN" });

    expect(await changeRole({ id: other.userId, role: "admin" })).toMatchObject(
      {
        ok: false,
        code: "FORBIDDEN",
      },
    );

    expect(await sendPasswordReset({ id: other.userId })).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
    });
  });

  test("un comprador tampoco, ni sobre su propia cuenta", async () => {
    const customer = await createCustomer();
    asSession(customer.userId, "customer");

    expect(
      await saveUserData({
        id: customer.userId,
        firstName: "Yo",
        lastName: "Mismo",
        phone: "11 5555 5555",
      }),
    ).toMatchObject({ ok: false, code: "FORBIDDEN" });

    // Para sus propios datos está «Mis datos», que filtra por sesión.
    expect(
      await changeRole({ id: customer.userId, role: "admin" }),
    ).toMatchObject({ ok: false, code: "FORBIDDEN" });
  });
});

describe("alta por invitación (RF-26)", () => {
  test("crea la identidad y el perfil, con su rol y su teléfono", async () => {
    const ana = await createCustomer();
    asSession(ana.userId, "admin");

    const { r, email } = await invite();
    expect(r.ok).toBe(true);
    if (!r.ok) return;

    const profile = await readProfile(r.data.id);
    expect(profile).toMatchObject({
      role: "customer",
      fullName: "Rosa Pereyra",
      email,
      // RF-05: normalizado, como en las otras dos vías de alta.
      phone: "+5491155555555",
    });

    // La identidad existe de verdad: es lo que hace que pueda entrar.
    const { data } = await createServiceClient().auth.admin.getUserById(
      r.data.id,
    );
    expect(data.user?.email).toBe(email);
    // `first_name` en los metadatos es con lo que E3 saluda.
    expect(data.user?.user_metadata).toMatchObject({ first_name: "Rosa" });
  });

  test("puede nacer administradora, que es la vía que reemplaza al UPDATE a mano", async () => {
    const ana = await createCustomer();
    asSession(ana.userId, "admin");

    const { r } = await invite({ role: "admin" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;

    expect((await readProfile(r.data.id)).role).toBe("admin");
  });

  test("el email repetido se contesta en el campo, no como un fallo", async () => {
    const ana = await createCustomer();
    asSession(ana.userId, "admin");

    const { email } = await invite();
    const r = await createUser({ ...NEW_USER_DATA, email });

    expect(r).toMatchObject({ ok: false, code: "VALIDATION" });
    if (r.ok) return;
    expect(
      (
        r.details?.fields as {
          properties?: Record<string, { errors: string[] }>;
        }
      )?.properties?.email?.errors[0],
    ).toContain("Ya hay una cuenta");
  });

  test("sin teléfono válido no hay alta, y no queda identidad suelta", async () => {
    const ana = await createCustomer();
    asSession(ana.userId, "admin");

    const email = randomEmail();
    const r = await createUser({
      ...NEW_USER_DATA,
      email,
      phone: "123",
    });

    expect(r).toMatchObject({ ok: false, code: "VALIDATION" });

    // La validación corre ANTES de tocar GoTrue: no hay nada que compensar.
    const [row] = await db.execute<{ n: number }>(sql`
      SELECT count(*)::int AS n FROM auth.users WHERE email = ${email}`);
    expect(row.n).toBe(0);
  });
});

describe("editar datos (RF-26)", () => {
  test("corrige nombre y teléfono, y el nombre para mostrar se rearma solo", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    asSession(ana.userId, "admin");

    expect(
      await saveUserData({
        id: other.userId,
        firstName: "María",
        lastName: "Gómez Paz",
        phone: "2920 55-5000",
      }),
    ).toMatchObject({ ok: true });

    expect(await readProfile(other.userId)).toMatchObject({
      fullName: "María Gómez Paz",
      phone: "+5492920555000",
    });
  });

  test("a quien no tiene teléfono se le corrige el nombre sin cargárselo", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    await db.execute(
      sql`UPDATE user_profiles SET phone = NULL WHERE id = ${other.userId}`,
    );
    asSession(ana.userId, "admin");

    expect(
      await saveUserData({
        id: other.userId,
        firstName: "María",
        lastName: "Gómez",
        phone: "",
      }),
    ).toMatchObject({ ok: true });

    expect(await readProfile(other.userId)).toMatchObject({
      fullName: "María Gómez",
      phone: null,
    });
  });

  test("a quien tiene teléfono no se le puede borrar", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    asSession(ana.userId, "admin");

    expect(
      await saveUserData({
        id: other.userId,
        firstName: "María",
        lastName: "Gómez",
        phone: "",
      }),
    ).toMatchObject({ ok: false, code: "VALIDATION" });
  });

  test("un id que no existe no encuentra nada", async () => {
    const ana = await createCustomer();
    asSession(ana.userId, "admin");

    expect(
      await saveUserData({
        id: randomUUID(),
        firstName: "Nadie",
        lastName: "Acá",
        phone: "11 5555 5555",
      }),
    ).toMatchObject({ ok: false, code: "NOT_FOUND" });
  });
});

describe("cambiar el rol (RF-26)", () => {
  test("da y quita el acceso al panel", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    await db.execute(sql`
      UPDATE user_profiles SET role = 'admin' WHERE id = ${ana.userId}`);
    asSession(ana.userId, "admin");

    expect(await changeRole({ id: other.userId, role: "admin" })).toMatchObject(
      {
        ok: true,
        data: { changed: true },
      },
    );
    expect((await readProfile(other.userId)).role).toBe("admin");

    expect(
      await changeRole({ id: other.userId, role: "customer" }),
    ).toMatchObject({ ok: true, data: { changed: true } });
    expect((await readProfile(other.userId)).role).toBe("customer");
  });

  test("pedir el rol que ya tiene no cambia nada", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    asSession(ana.userId, "admin");

    expect(
      await changeRole({ id: other.userId, role: "customer" }),
    ).toMatchObject({ ok: true, data: { changed: false } });
  });

  test("no se lo puede cambiar a sí misma", async () => {
    const ana = await createCustomer();
    await db.execute(sql`
      UPDATE user_profiles SET role = 'admin' WHERE id = ${ana.userId}`);
    asSession(ana.userId, "admin");

    // Es la regla que RF-26 pide, y la que evita el clic distraído que deja
    // a quien lo hizo sin panel en la pantalla siguiente.
    const r = await changeRole({ id: ana.userId, role: "customer" });
    expect(r).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect((await readProfile(ana.userId)).role).toBe("admin");
  });

  test("a la última administradora no se le quita el rol", async () => {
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

      expect(await countAdmins()).toBe(1);

      const r = await changeRole({ id: single.userId, role: "customer" });
      expect(r).toMatchObject({ ok: false, code: "VALIDATION" });
      expect(r).toMatchObject({ message: expect.stringContaining("única") });
      expect((await readProfile(single.userId)).role).toBe("admin");
    } finally {
      for (const p of previous) {
        await db.execute(sql`
          UPDATE user_profiles SET role = 'admin' WHERE id = ${p.id}`);
      }
    }
  });
});

describe("restablecer la contraseña (RF-26)", () => {
  test("dispara el email de recuperación a la dirección de la cuenta", async () => {
    const ana = await createCustomer();
    asSession(ana.userId, "admin");

    const { r } = await invite();
    expect(r.ok).toBe(true);
    if (!r.ok) return;

    const sent = await sendPasswordReset({ id: r.data.id });
    expect(sent).toMatchObject({ ok: true });
    if (!sent.ok) return;
    // La pantalla dice a qué dirección salió, así que la acción la devuelve.
    expect(sent.data.email).toContain("@ejemplo.test");
  });

  test("a una cuenta bloqueada no se le manda: no va a poder entrar igual", async () => {
    const ana = await createCustomer();
    const other = await createCustomer();
    await db.execute(sql`
      UPDATE user_profiles
         SET is_banned = true, ban_reason = 'Prueba', banned_at = now()
       WHERE id = ${other.userId}`);
    asSession(ana.userId, "admin");

    expect(await sendPasswordReset({ id: other.userId })).toMatchObject({
      ok: false,
      code: "VALIDATION",
    });
  });

  test("un id que no existe no encuentra nada", async () => {
    const ana = await createCustomer();
    asSession(ana.userId, "admin");

    expect(await sendPasswordReset({ id: randomUUID() })).toMatchObject({
      ok: false,
      code: "NOT_FOUND",
    });
  });
});

describe("lo que la pantalla lee", () => {
  test("busca por nombre y por email, sin que los acentos molesten", async () => {
    const ana = await createCustomer();
    asSession(ana.userId, "admin");

    const { r, email } = await invite({
      firstName: "Martín",
      lastName: "Gómez",
    });
    if (!r.ok) return;

    const byName = await listUsers({ ...EMPTY_FILTERS, q: "gomez" });
    expect(byName.users.map((u) => u.id)).toContain(r.data.id);

    const byEmail = await listUsers({
      ...EMPTY_FILTERS,
      q: email.split("@")[0],
    });
    expect(byEmail.users.map((u) => u.id)).toContain(r.data.id);

    const other = await listUsers({
      ...EMPTY_FILTERS,
      q: "zzzz-no-existe",
    });
    expect(other.users).toHaveLength(0);
  });

  test("filtra por rol y por estado", async () => {
    const ana = await createCustomer();
    asSession(ana.userId, "admin");

    const { r } = await invite({ role: "admin" });
    if (!r.ok) return;

    const admins = await listUsers({ ...EMPTY_FILTERS, role: "admin" });
    expect(admins.users.map((u) => u.id)).toContain(r.data.id);
    expect(admins.users.every((u) => u.role === "admin")).toBe(true);

    const customers = await listUsers({
      ...EMPTY_FILTERS,
      role: "customer",
    });
    expect(customers.users.map((u) => u.id)).not.toContain(r.data.id);

    await db.execute(sql`
      UPDATE user_profiles
         SET is_banned = true, ban_reason = 'Prueba', banned_at = now()
       WHERE id = ${r.data.id}`);

    const bannedUsers = await listUsers({
      ...EMPTY_FILTERS,
      status: "bloqueados",
    });
    expect(bannedUsers.users.map((u) => u.id)).toContain(r.data.id);
    expect(bannedUsers.users.every((u) => u.banned)).toBe(true);

    const active = await listUsers({
      ...EMPTY_FILTERS,
      status: "activos",
    });
    expect(active.users.map((u) => u.id)).not.toContain(r.data.id);
  });

  test("la ficha trae sus últimas órdenes y cuántas tiene en total", async () => {
    const ana = await createCustomer();
    const customer = await createCustomer();
    asSession(ana.userId, "admin");

    const { variantId } = await createVariant({ total: 50 });
    const orderNumbers: number[] = [];
    // Seis, para que se vea que la ficha muestra cinco.
    for (let i = 0; i < 6; i += 1) {
      const { orderId } = await createActiveOrder([{ variantId, quantity: 1 }]);
      await db.execute(sql`
        UPDATE orders SET user_id = ${customer.userId} WHERE id = ${orderId}`);
      const [row] = await db.execute<{ orderNumber: number }>(sql`
        SELECT order_number AS "orderNumber" FROM orders WHERE id = ${orderId}`);
      orderNumbers.push(row.orderNumber);
    }

    const productDetail = await readAdminUser(customer.userId);
    expect(productDetail).not.toBeNull();
    expect(productDetail!.orders).toBe(6);
    expect(productDetail!.recentOrders).toHaveLength(5);
    // De la más nueva a la más vieja: la primera de las seis queda afuera.
    expect(productDetail!.recentOrders.map((o) => o.orderNumber)).not.toContain(
      orderNumbers[0],
    );
    expect(productDetail!.recentOrders[0].units).toBe(1);

    // Y el listado cuenta lo mismo sin traer las órdenes.
    const listing = await listUsers({
      ...EMPTY_FILTERS,
      q: customer.userId.slice(0, 0) || "Compradora",
    });
    const row = listing.users.find((u) => u.id === customer.userId);
    expect(row?.orders).toBe(6);
  });

  test("un id que no existe no devuelve ficha", async () => {
    expect(await readAdminUser(randomUUID())).toBeNull();
  });
});
