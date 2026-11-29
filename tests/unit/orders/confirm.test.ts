import { randomUUID } from "node:crypto";

import { beforeEach, describe, expect, test, vi } from "vitest";

import { domainError } from "@/lib/errors";
import { readErrors } from "@/lib/form";

/**
 * La acción que confirma el pedido (RF-11 · TS §6.2, §8.4), sobre la creación
 * que ya prueba `create.test.ts`. Sesión y creación simuladas: una sesión de
 * verdad pediría GoTrue y cookies.
 */

const session = vi.hoisted(() => ({ current: null as unknown }));
const create = vi.hoisted(() => ({ fn: vi.fn() }));

vi.mock("@/lib/session", () => ({ getSession: async () => session.current }));
// RF-11 se mira en `auth.users`; acá sale de la sesión simulada. Que manda la
// base lo prueba `tests/unit/users/verification.test.ts`.
vi.mock("@/modules/users/verification", () => ({
  isEmailConfirmed: async () =>
    (session.current as { identity: { emailVerified: boolean } }).identity
      .emailVerified,
}));
vi.mock("@sentry/nextjs", () => ({ captureException: () => undefined }));
vi.mock("@/modules/orders/create", () => ({
  createOrderFromCart: create.fn,
}));

const { confirmOrder } = await import("@/modules/orders/actions");

function fakeSession({ verified = true } = {}) {
  return {
    identity: {
      userId: "u1",
      email: "ana@ejemplo.test",
      emailVerified: verified,
    },
    role: "customer",
    profile: {
      id: "u1",
      email: "ana@ejemplo.test",
      isBanned: false,
      banReason: null,
      closureRequestedAt: null,
    },
  };
}

const ADDRESS_ID = randomUUID();
const VARIANT_ID = randomUUID();

function request(changes: Record<string, unknown> = {}) {
  return {
    idempotencyKey: randomUUID(),
    name: "Ana Pérez",
    phone: "2920 55 5555",
    delivery: "envio",
    addressId: ADDRESS_ID,
    expected: [{ variantId: VARIANT_ID, unitPrice: "1000.00", quantity: 1 }],
    ...changes,
  } as Parameters<typeof confirmOrder>[0];
}

beforeEach(() => {
  session.current = fakeSession();
  create.fn.mockReset();
  create.fn.mockResolvedValue({
    orderId: "o1",
    orderNumber: 1043,
    alreadyExisted: false,
  });
});

describe("lo que tiene que funcionar", () => {
  test("el envío lleva la dirección elegida, y el teléfono sale normalizado", async () => {
    const r = await confirmOrder(request());

    expect(r).toEqual({ ok: true, data: { orderNumber: 1043 } });
    expect(create.fn).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "u1",
        delivery: { kind: "envio", addressId: ADDRESS_ID },
        customerName: "Ana Pérez",
        customerEmail: "ana@ejemplo.test",
        customerPhone: "+5492920555555",
      }),
    );
  });

  test("el retiro no pide dirección, y no la manda aunque llegue una", async () => {
    await confirmOrder(request({ delivery: "retiro" }));
    expect(create.fn).toHaveBeenCalledWith(
      expect.objectContaining({ delivery: { kind: "retiro" } }),
    );

    await confirmOrder(request({ delivery: "retiro", addressId: undefined }));
    expect(create.fn).toHaveBeenCalledTimes(2);
  });
});

describe("lo que no deja confirmar", () => {
  test("con el email sin verificar no se crea nada (RF-11)", async () => {
    session.current = fakeSession({ verified: false });

    const r = await confirmOrder(request());

    expect(r).toMatchObject({ ok: false, code: "EMAIL_NOT_VERIFIED" });
    expect(create.fn).not.toHaveBeenCalled();
  });

  test("el envío sin dirección se rechaza en su campo", async () => {
    const r = await confirmOrder(request({ addressId: undefined }));

    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(readErrors(r).fields).toMatchObject({
      addressId: "Elegí a dónde te lo enviamos.",
    });
    expect(create.fn).not.toHaveBeenCalled();
  });

  test("sin teléfono no hay pedido: es el canal de la venta", async () => {
    const r = await confirmOrder(request({ phone: "  " }));

    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(readErrors(r).fields).toMatchObject({
      phone: "Necesitamos tu teléfono para coordinar la entrega.",
    });
  });

  test("la dirección borrada en otra pestaña se avisa en su campo (F6.2)", async () => {
    create.fn.mockRejectedValue(domainError("NOT_FOUND"));

    const r = await confirmOrder(request());

    expect(r).toMatchObject({ ok: false, code: "NOT_FOUND" });
    if (r.ok) return;
    expect(readErrors(r)).toMatchObject({
      general: null,
      fields: {
        addressId:
          "Esa dirección ya no está en tu libreta. Elegí otra o cargá una nueva.",
      },
    });
  });

  test("la cantidad es parte de lo que vio: sin ella no se compara", async () => {
    const r = await confirmOrder(
      request({ expected: [{ variantId: VARIANT_ID, unitPrice: "1000.00" }] }),
    );

    expect(r).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(create.fn).not.toHaveBeenCalled();
  });

  test("un precio mal formado no llega a compararse", async () => {
    const r = await confirmOrder(
      request({ expected: [{ variantId: VARIANT_ID, unitPrice: "1.000,00" }] }),
    );

    expect(r).toMatchObject({ ok: false, code: "VALIDATION" });
    expect(create.fn).not.toHaveBeenCalled();
  });
});
