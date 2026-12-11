import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test, vi } from "vitest";

import { db } from "@/db";
import { newActionKey } from "@/lib/action-key";
import { todayInArgentina } from "@/lib/dates";
import { counters, cleanCatalog, createVariant } from "@/tests/support/catalog";
import { cleanCustomers, createCustomer } from "@/tests/support/customers";
import { cleanOrders } from "@/tests/support/orders";

/**
 * La puerta del alta manual (RF-24 · TS §6.2); el dominio va en
 * `manual.test.ts`. Acá: quién puede cargar una venta, la validación de lo que
 * escribe una persona y que con envío la dirección sea obligatoria.
 */

const session = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@/lib/session", () => ({
  getSession: async () => session.current,
  // Sin sesión es sin cuenta: lo de una cuenta sin perfil lo prueba
  // `tests/unit/security/action-without-profile.test.ts`.
  getIdentity: async () => null,
}));
vi.mock("@sentry/nextjs", () => ({ captureException: () => undefined }));
vi.mock("next/cache", () => ({ refresh: () => undefined }));

const { createManualOrder, searchVariants, searchCustomers } =
  await import("@/modules/orders/actions-manual");
const { readAdminOrder } = await import("@/modules/orders/queries-admin");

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

const created: number[] = [];

/** Lo mínimo que el formulario manda, para variar sólo lo que cada test mira. */
function formInput(variantId: string, changes: Record<string, unknown> = {}) {
  return {
    idempotencyKey: newActionKey(),
    items: [{ variantId, quantity: 1, price: "1000.00" }],
    status: "finalizada" as const,
    saleDate: todayInArgentina(),
    name: "Rosa Pereyra",
    phone: "2920555555",
    delivery: "retiro" as const,
    ...changes,
  };
}

afterEach(async () => {
  session.current = null;
  for (const orderNumber of created.splice(0)) {
    await db.execute(
      sql`DELETE FROM orders WHERE order_number = ${orderNumber}`,
    );
  }
  await cleanOrders();
  await cleanCustomers();
  await cleanCatalog();
});

describe("quién puede cargar una venta", () => {
  test("sin sesión no se carga ni se busca nada", async () => {
    const { variantId } = await createVariant({ total: 5 });

    expect(await createManualOrder(formInput(variantId))).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
    });
    expect(await searchVariants({ q: "teclado" })).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
    });
    expect(await searchCustomers({ q: "rosa" })).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
    });

    expect(await counters(variantId)).toMatchObject({ stockTotal: 5 });
  });

  test("un comprador tampoco: cargar ventas es del panel", async () => {
    const rosa = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });

    asSession(rosa.userId, "customer");
    expect(await createManualOrder(formInput(variantId))).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
    });
    // El buscador también: devuelve precios y stock de todo el catálogo.
    expect(await searchVariants({ q: "teclado" })).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
    });
  });
});

describe("la clave del envío (TS §8.5)", () => {
  test("sin clave no se carga", async () => {
    const ana = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });

    asSession(ana.userId, "admin");
    const r = await createManualOrder(
      formInput(variantId, { idempotencyKey: undefined }),
    );
    expect(r).toMatchObject({ ok: false, code: "VALIDATION" });
  });

  test("la misma clave dos veces devuelve la misma orden", async () => {
    const ana = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });
    const sent = formInput(variantId);

    asSession(ana.userId, "admin");
    const first = await createManualOrder(sent);
    const second = await createManualOrder(sent);

    expect(first.ok && second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    created.push(first.data.orderNumber);
    expect(second.data.orderNumber).toBe(first.data.orderNumber);
  });
});

describe("lo que escribe una persona (RF-24)", () => {
  test("la coma decimal se acepta y el email vacío se guarda en nulo", async () => {
    const ana = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });

    asSession(ana.userId, "admin");
    const r = await createManualOrder(
      formInput(variantId, {
        items: [{ variantId, quantity: 2, price: "1500,50" }],
        email: "",
      }),
    );

    expect(r.ok).toBe(true);
    if (!r.ok) return;
    created.push(r.data.orderNumber);

    // «1500,50» es lo que escribe cualquiera en Argentina; pedirle que use
    // punto sería pedirle que escriba como la base.
    const after = (await readAdminOrder(r.data.orderNumber))!;
    expect(after.total).toBe("3001.00");
    expect(after.customerEmail).toBeNull();
  });

  test("el teléfono es obligatorio, también acá (RF-05)", async () => {
    const ana = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });

    asSession(ana.userId, "admin");
    const r = await createManualOrder(formInput(variantId, { phone: "" }));

    expect(r).toMatchObject({ ok: false, code: "VALIDATION" });
  });

  test("un precio negativo no es un descuento", async () => {
    const ana = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });

    asSession(ana.userId, "admin");
    const r = await createManualOrder(
      formInput(variantId, {
        items: [{ variantId, quantity: 1, price: "-100.00" }],
      }),
    );

    expect(r).toMatchObject({ ok: false, code: "VALIDATION" });
  });

  test("sin renglones no hay orden", async () => {
    const ana = await createCustomer();
    asSession(ana.userId, "admin");

    const r = await createManualOrder({
      idempotencyKey: newActionKey(),
      items: [],
      status: "finalizada",
      saleDate: todayInArgentina(),
      name: "Rosa Pereyra",
      phone: "2920555555",
      delivery: "retiro",
    });

    expect(r).toMatchObject({ ok: false, code: "VALIDATION" });
  });
});

describe("con envío, la dirección es obligatoria (RF-24)", () => {
  test("elegir envío y no escribirla no guarda nada", async () => {
    const ana = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });

    asSession(ana.userId, "admin");
    const r = await createManualOrder(
      formInput(variantId, { delivery: "envio" }),
    );

    // Sin la regla, la orden se guardaría sin dirección y §5.6 la leería como
    // un retiro: no sería un dato faltante, sería una orden que miente.
    expect(r).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(await counters(variantId)).toMatchObject({ stockTotal: 5 });
  });

  test("una localidad de fuera de la zona se rechaza (RN-10)", async () => {
    const ana = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });

    asSession(ana.userId, "admin");
    const r = await createManualOrder(
      formInput(variantId, {
        delivery: "envio",
        address: {
          recipientName: "Rosa Pereyra",
          phone: "2920555555",
          street: "Av. Siempreviva",
          number: "742",
          locality: "Córdoba",
          otherLocality: "",
          otherProvince: "",
        },
      }),
    );

    expect(r).toMatchObject({ ok: false, code: "VALIDATION" });
  });

  test("con la dirección completa, la orden guarda el snapshot y su código postal", async () => {
    const ana = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });

    asSession(ana.userId, "admin");
    const r = await createManualOrder(
      formInput(variantId, {
        delivery: "envio",
        address: {
          recipientName: "Rosa Pereyra",
          phone: "2920555555",
          street: "Av. Siempreviva",
          number: "742",
          apartment: "2 B",
          locality: "Carmen de Patagones",
          otherLocality: "",
          otherProvince: "",
          notes: "Portón verde",
        },
      }),
    );

    expect(r.ok).toBe(true);
    if (!r.ok) return;
    created.push(r.data.orderNumber);

    // La provincia y el CP NO se preguntan: se deducen de la localidad.
    const after = (await readAdminOrder(r.data.orderNumber))!;
    expect(after.shippingAddress).toMatchObject({
      street: "Av. Siempreviva",
      number: "742",
      apartment: "2 B",
      city: "Carmen de Patagones",
      province: "Buenos Aires",
      postalCode: "8504",
      notes: "Portón verde",
    });
  });

  test("con retiro, la dirección que quedó escrita se ignora", async () => {
    const ana = await createCustomer();
    const { variantId } = await createVariant({ total: 5 });

    asSession(ana.userId, "admin");
    const r = await createManualOrder(
      formInput(variantId, {
        delivery: "retiro",
        // Se escribió, se cambió de opinión y se guardó: manda la elección.
        address: {
          recipientName: "Rosa Pereyra",
          phone: "2920555555",
          street: "Av. Siempreviva",
          number: "742",
          locality: "Viedma",
          otherLocality: "",
          otherProvince: "",
        },
      }),
    );

    expect(r.ok).toBe(true);
    if (!r.ok) return;
    created.push(r.data.orderNumber);

    expect(
      (await readAdminOrder(r.data.orderNumber))!.shippingAddress,
    ).toBeNull();
  });
});

describe("los buscadores", () => {
  test("encuentran por nombre y traen los dos contadores", async () => {
    const ana = await createCustomer();
    const { variantId, productId } = await createVariant({
      total: 7,
      reserved: 2,
    });
    const [product] = await db.execute<{ name: string }>(sql`
      SELECT name FROM products WHERE id = ${productId}`);

    asSession(ana.userId, "admin");
    const r = await searchVariants({ q: product.name.slice(0, 12) });

    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const found = r.data.results.find((v) => v.variantId === variantId);
    // Los dos, porque cada acción mira uno distinto (§8.1): finalizada
    // descuenta del stock y activa compromete el disponible.
    expect(found).toMatchObject({ stock: 7, available: 5 });
  });

  test("el de compradores no ofrece cuentas bloqueadas ni en baja", async () => {
    const ana = await createCustomer();
    const rosa = await createCustomer();
    const other = await createCustomer();

    await db.execute(sql`
      UPDATE user_profiles
         SET is_banned = true, ban_reason = 'prueba'
       WHERE id = ${rosa.userId}`);
    await db.execute(sql`
      UPDATE user_profiles
         SET closure_requested_at = now(), closure_reason = 'prueba'
       WHERE id = ${other.userId}`);

    asSession(ana.userId, "admin");
    const r = await searchCustomers({ q: "Compradora" });

    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const ids = r.data.results.map((c) => c.id);
    // Asociarle una orden a una cuenta que está saliendo del sistema es
    // prometerle un «Mis compras» que no va a poder abrir (RF-27, RF-34).
    expect(ids).not.toContain(rosa.userId);
    expect(ids).not.toContain(other.userId);
  });

  test("con menos de dos letras no busca nada", async () => {
    const ana = await createCustomer();
    asSession(ana.userId, "admin");

    const r = await searchVariants({ q: "a" });
    expect(r.ok && r.data.results).toEqual([]);
  });
});

/**
 * Una venta se puede cargar tarde: los reportes la cuentan en su día, no en el
 * de la carga.
 */
describe("la fecha de la venta (RF-24)", () => {
  /** `AAAA-MM-DD` de hace `dias` días, en Argentina. */
  function daysAgo(days: number): string {
    const [a, m, d] = todayInArgentina().split("-").map(Number);
    return new Date(Date.UTC(a, m - 1, d - days)).toISOString().slice(0, 10);
  }

  /** El día de una fecha guardada, en Argentina. */
  async function argentinaDay(iso: string): Promise<string> {
    const [row] = await db.execute<{ day: string }>(sql`
      SELECT to_char(${iso}::timestamptz AT TIME ZONE
               'America/Argentina/Buenos_Aires', 'YYYY-MM-DD') AS day`);
    return row.day;
  }

  async function submitManualOrder(
    variantId: string,
    changes: Record<string, unknown>,
  ) {
    const ana = await createCustomer();
    asSession(ana.userId, "admin");
    const r = await createManualOrder(formInput(variantId, changes));
    if (r.ok) created.push(r.data.orderNumber);
    return r;
  }

  test("una venta de días atrás queda finalizada ese día, y cargada hoy", async () => {
    const { variantId } = await createVariant({ total: 5 });
    const r = await submitManualOrder(variantId, { saleDate: daysAgo(6) });

    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const order = (await readAdminOrder(r.data.orderNumber))!;
    expect(await argentinaDay(order.finalizedAt!)).toBe(daysAgo(6));
    expect(await argentinaDay(order.createdAt)).toBe(todayInArgentina());
  });

  test("con la fecha de hoy, la venta es de ahora", async () => {
    const { variantId } = await createVariant({ total: 5 });
    const before = Date.now();
    const r = await submitManualOrder(variantId, {});

    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const order = (await readAdminOrder(r.data.orderNumber))!;
    expect(new Date(order.finalizedAt!).getTime()).toBeGreaterThanOrEqual(
      before - 5000,
    );
  });

  test("una fecha futura no se acepta", async () => {
    const { variantId } = await createVariant({ total: 5 });
    const r = await submitManualOrder(variantId, { saleDate: daysAgo(-1) });

    expect(r).toMatchObject({ ok: false, code: "VALIDATION" });
    expect((await counters(variantId)).stockTotal).toBe(5);
  });

  test("finalizada sin fecha no se acepta", async () => {
    const { variantId } = await createVariant({ total: 5 });
    const r = await submitManualOrder(variantId, { saleDate: undefined });

    expect(r).toMatchObject({ ok: false, code: "VALIDATION" });
  });

  test("una activa ignora la fecha: su venta es cuando se finalice", async () => {
    const { variantId } = await createVariant({ total: 5 });
    const r = await submitManualOrder(variantId, {
      status: "activa",
      saleDate: daysAgo(3),
    });

    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const order = (await readAdminOrder(r.data.orderNumber))!;
    expect(order.finalizedAt).toBeNull();
  });
});
