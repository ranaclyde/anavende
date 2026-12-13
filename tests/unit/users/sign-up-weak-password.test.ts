import { AuthWeakPasswordError } from "@supabase/supabase-js";
import { describe, expect, test, vi } from "vitest";

/**
 * El alta con una contraseña que GoTrue rechaza: el motivo vuelve al campo
 * y no termina en un error genérico. GoTrue local no revisa filtraciones,
 * así que la respuesta se simula.
 */

vi.mock("@sentry/nextjs", () => ({ captureException: () => undefined }));
vi.mock("next/cache", () => ({ refresh: () => undefined }));
vi.mock("next/navigation", () => ({ redirect: () => undefined }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getClaims: async () => ({ data: null, error: null }),
      signUp: async () => ({
        data: { user: null, session: null },
        error: new AuthWeakPasswordError("Password is known to be weak", 422, [
          "pwned",
        ]),
      }),
    },
  }),
}));

const { signUpUser } = await import("@/modules/users/actions");

describe("alta con una contraseña débil para el servidor", () => {
  test("el motivo cae en el campo de la contraseña", async () => {
    const r = await signUpUser({
      firstName: "Rosa",
      lastName: "Pereyra",
      email: "rosa-filtrada@ejemplo.test",
      phone: "1155550000",
      password: "Superman2019",
    });

    expect(r).toMatchObject({
      ok: false,
      code: "VALIDATION",
      details: {
        fields: {
          properties: {
            password: {
              errors: [
                "Esta contraseña apareció en una filtración de datos. Elegí otra.",
              ],
            },
          },
        },
      },
    });
  });
});
