import { afterEach, describe, expect, test, vi } from "vitest";

/**
 * Una cuenta sin perfil (entró con Google y no pasó por `/completar-perfil`)
 * no corre la acción, como sin sesión (§13.4, RF-06); pero decirle
 * «Necesitás iniciar sesión» a quien ya inició sesión es falso.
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

  test("con cuenta y sin perfil, pide completar el perfil y no corre", async () => {
    who.identity = { userId: "00000000-0000-0000-0000-000000000001" };

    const r = await customerOnly(undefined);

    expect(r).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
      message: "Te falta completar tu perfil. Completalo y probá de nuevo.",
    });
    expect(ran).not.toHaveBeenCalled();
  });
});
