import { afterEach, describe, expect, test, vi } from "vitest";

import { availableProviders } from "@/modules/users/providers";

/**
 * El primero va contra el GoTrue del stack local, que no tiene ningún
 * proveedor prendido: prueba que la dirección, la clave y la forma de la
 * respuesta son las de verdad. Los demás reemplazan `fetch`, porque prender
 * Google en el stack local pediría credenciales reales.
 */

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function jsonResponse(body: unknown, status = 200) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json(body, { status })),
  );
}

describe("availableProviders", () => {
  test("el GoTrue local contesta y no tiene ninguno prendido", async () => {
    // Sin esto pasaría igual con GoTrue caído: los dos casos dan `[]`.
    const error = vi.spyOn(console, "error");
    expect(await availableProviders()).toEqual([]);
    expect(error).not.toHaveBeenCalled();
  });

  test("devuelve solo los prendidos, en el orden de los botones", async () => {
    jsonResponse({
      external: { facebook: true, github: true, google: true, email: true },
    });
    expect(await availableProviders()).toEqual(["google", "facebook"]);
  });

  test("Google prendido y Facebook apagado: solo Google", async () => {
    jsonResponse({ external: { google: true, facebook: false } });
    expect(await availableProviders()).toEqual(["google"]);
  });

  test("si GoTrue responde con error, ninguno", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    jsonResponse({ msg: "Invalid API key" }, 401);
    expect(await availableProviders()).toEqual([]);
  });

  test("si GoTrue no contesta, ninguno", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );
    expect(await availableProviders()).toEqual([]);
  });
});
