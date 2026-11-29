import { beforeEach, describe, expect, test, vi } from "vitest";
import { z } from "zod";

/**
 * La baja pedida deja la cuenta de solo lectura, y la ejecutada la deja
 * afuera de todo. RF-34 · TS §6.2, paso 2b. Se prueba en el envoltorio porque
 * ahí vive la regla; la sesión se simula.
 */

const session = vi.hoisted(() => ({ current: null as unknown }));

vi.mock("@/lib/session", () => ({ getSession: async () => session.current }));
vi.mock("@sentry/nextjs", () => ({ captureException: () => undefined }));

const { action } = await import("@/lib/action");

function fakeSession(requestedClosure: boolean, closed = false) {
  return {
    identity: { userId: "u1" },
    role: "customer",
    profile: {
      id: "u1",
      isBanned: false,
      banReason: null,
      closureRequestedAt: requestedClosure ? new Date() : null,
      closedAt: closed ? new Date() : null,
    },
  };
}

const noInput = z.object({});

const regularAction = action
  .input(noInput)
  .auth("customer")
  .handler(async () => "hecho");

const allowedAction = action
  .input(noInput)
  .auth("customer")
  .evenWithPendingClosure()
  .handler(async () => "hecho");

// La marca se declara en cualquier orden y sobrevive a `input` y `auth`.
const allowedBefore = action
  .evenWithPendingClosure()
  .input(noInput)
  .auth("customer")
  .handler(async () => "hecho");

const publicAction = action
  .input(noInput)
  .auth("public")
  .handler(async () => "hecho");

beforeEach(() => {
  session.current = null;
});

describe("sin la baja pedida", () => {
  test("una acción de comprador anda como siempre", async () => {
    session.current = fakeSession(false);
    expect(await regularAction({})).toEqual({ ok: true, data: "hecho" });
  });
});

describe("con la baja pedida", () => {
  test("una acción de comprador se rechaza, con el motivo y la salida", async () => {
    session.current = fakeSession(true);
    expect(await regularAction({})).toMatchObject({
      ok: false,
      code: "ACCOUNT_CLOSURE_PENDING",
      message: expect.stringContaining("retirá el pedido"),
    });
  });

  test("las que se declaran con `evenWithPendingClosure` siguen andando", async () => {
    session.current = fakeSession(true);
    expect(await allowedAction({})).toEqual({ ok: true, data: "hecho" });
    expect(await allowedBefore({})).toEqual({ ok: true, data: "hecho" });
  });

  test("las acciones públicas no se tocan", async () => {
    session.current = fakeSession(true);
    expect(await publicAction({})).toEqual({ ok: true, data: "hecho" });
  });
});

describe("con la baja ya ejecutada (F7.9)", () => {
  test("ni siquiera las declaradas con `evenWithPendingClosure`", async () => {
    session.current = fakeSession(true, true);

    // Con la baja PEDIDA la excepción existe para retirar el pedido;
    // ejecutada, la cuenta ya no está.
    expect(await regularAction({})).toMatchObject({
      ok: false,
      code: "ACCOUNT_CLOSED",
    });
    expect(await allowedAction({})).toMatchObject({
      ok: false,
      code: "ACCOUNT_CLOSED",
    });
  });

  test("un perfil sin la columna leída no es una cuenta dada de baja", async () => {
    const withoutColumn = fakeSession(false) as {
      profile: { closedAt?: Date | null };
    };
    delete withoutColumn.profile.closedAt;
    session.current = withoutColumn;

    // Se inclina hacia dejar pasar: con `!== null`, un `undefined` dejaría a
    // toda la tienda afuera de su cuenta.
    expect(await regularAction({})).toEqual({ ok: true, data: "hecho" });
  });
});
