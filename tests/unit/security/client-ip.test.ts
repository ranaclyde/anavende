import { createServerClient } from "@supabase/ssr";
import { afterEach, describe, expect, test, vi } from "vitest";

import { goTrueHeaders } from "@/lib/supabase/client-ip";

/** La IP del comprador viaja a GoTrue con la clave. TS §16. */

const KEY = "a".repeat(64);

afterEach(() => vi.unstubAllEnvs());

function request(headers: Record<string, string>) {
  return new Headers(headers);
}

describe("goTrueHeaders", () => {
  test("con la clave y la IP de Cloudflare, manda las dos", () => {
    vi.stubEnv("SUPABASE_CLAVE_CLIENTE_IP", KEY);
    expect(
      goTrueHeaders(request({ "cf-connecting-ip": "203.0.113.7" })),
    ).toEqual({
      "X-Anavende-Clave": KEY,
      "X-Anavende-Cliente-Ip": "203.0.113.7",
    });
  });

  test("también una IPv6", () => {
    vi.stubEnv("SUPABASE_CLAVE_CLIENTE_IP", KEY);
    expect(
      goTrueHeaders(request({ "cf-connecting-ip": "2001:db8::1" })),
    ).toMatchObject({ "X-Anavende-Cliente-Ip": "2001:db8::1" });
  });

  test("sin la clave no manda nada: en desarrollo y en los tests", () => {
    vi.stubEnv("SUPABASE_CLAVE_CLIENTE_IP", "");
    expect(
      goTrueHeaders(request({ "cf-connecting-ip": "203.0.113.7" })),
    ).toEqual({});
  });

  test("sin Cloudflare no manda nada, ni toma X-Forwarded-For", () => {
    vi.stubEnv("SUPABASE_CLAVE_CLIENTE_IP", KEY);
    expect(
      goTrueHeaders(request({ "x-forwarded-for": "203.0.113.7" })),
    ).toEqual({});
  });

  test("lo que no tiene forma de IP no se manda", () => {
    vi.stubEnv("SUPABASE_CLAVE_CLIENTE_IP", KEY);
    for (const odd of ["1.2.3.4, 5.6.7.8", "<script>", "x".repeat(60)]) {
      expect(goTrueHeaders(request({ "cf-connecting-ip": odd }))).toEqual({});
    }
  });
});

describe("el cliente de Supabase las manda a GoTrue", () => {
  test("en el ingreso y en la renovación de la sesión", async () => {
    const seen: Headers[] = [];
    const spy: typeof fetch = async (input, init) => {
      seen.push(new Headers(init?.headers));
      void input;
      return new Response(JSON.stringify({ error: "x" }), { status: 400 });
    };

    const supabase = createServerClient(
      "https://supabase.ejemplo.test",
      "clave-publica",
      {
        global: {
          headers: {
            "X-Anavende-Clave": KEY,
            "X-Anavende-Cliente-Ip": "203.0.113.7",
          },
          fetch: spy,
        },
        cookies: { getAll: () => [], setAll: () => undefined },
      },
    );

    await supabase.auth.signInWithPassword({
      email: "ana@ejemplo.test",
      password: "lo-que-sea",
    });
    await supabase.auth.refreshSession({ refresh_token: "un-token" });

    expect(seen.length).toBeGreaterThanOrEqual(2);
    for (const h of seen) {
      expect(h.get("x-anavende-clave")).toBe(KEY);
      expect(h.get("x-anavende-cliente-ip")).toBe("203.0.113.7");
    }
  });
});
