import { afterEach, describe, expect, test, vi } from "vitest";

/**
 * Una identidad sin perfil —solo queda si falló el alta de Google— no corre
 * la acción, y cuenta como sin sesión (§13.4): la vuelta de Google le cerró
 * la sesión.
 */

const who = vi.hoisted(() => ({
  session: null as unknown,
  identity: null as unknown,
}));
vi.mock("@/lib/session", () => ({
  getSession: async () => who.session,
  getIdentity: async () => who.identity,
}));
vi.mock("@sentry/nextjs", () => ({ captureException: () => undefined }));

const { action } = await import("@/lib/action");

const ran = vi.fn();
const customerOnly = action.auth("customer").handler(async () => {
  ran();
  return "hecho";
});

afterEach(() => {
  who.session = null;
  who.identity = null;
  ran.mockReset();
});

describe("una acción de comprador", () => {
  test("sin nadie adentro, pide iniciar sesión", async () => {
    const r = await customerOnly(undefined);

    expect(r).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
      message: "Necesitás iniciar sesión para hacer eso.",
    });
    expect(ran).not.toHaveBeenCalled();
  });

  test("con identidad y sin perfil, tampoco corre", async () => {
    who.identity = { userId: "00000000-0000-0000-0000-000000000001" };

    const r = await customerOnly(undefined);

    expect(r).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
      message: "Necesitás iniciar sesión para hacer eso.",
    });
    expect(ran).not.toHaveBeenCalled();
  });
});
