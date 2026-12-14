import type { Resolver } from "react-hook-form";
import { afterEach, describe, expect, test, vi } from "vitest";

import { rate, withStrongPassword } from "@/lib/password-strength";

/**
 * El indicador de seguridad de la contraseña (#267). Mide patrones con
 * zxcvbn-ts, no cuenta mayúsculas ni símbolos, y es solo para el navegador:
 * la regla de verdad la pone GoTrue.
 */

describe("rate", () => {
  test.each([
    ["12345678", "una secuencia"],
    ["perro123", "una palabra común con números"],
    ["Password1!", "la contraseña de manual con mayúscula y símbolo"],
    ["anavende2026", "el nombre de la tienda"],
  ])("%s es débil: %s", async (password) => {
    expect((await rate(password)).level).toBe("weak");
  });

  test("una frase larga es muy segura", async () => {
    expect((await rate("mate con bizcochitos")).level).toBe("very-strong");
  });

  test("con menos de 8 es débil y dice cuántos faltan", async () => {
    expect(await rate("x9#Lq2v")).toEqual({ level: "weak", missing: 1 });
  });

  test("cuenta el largo como Zod, sin frenar lo que el servidor acepta", async () => {
    // Cuatro emojis son 8 unidades para Zod y GoTrue, aunque se vean como 4.
    expect((await rate("😀😀😀😀ab")).missing).toBe(0);
  });

  test("el nombre de quien se registra cuenta como fácil de adivinar", async () => {
    const without = await rate("rosapereyra77");
    const withName = await rate("rosapereyra77", ["Rosa", "Pereyra"]);
    expect(withName.level).toBe("weak");
    expect(without.level).not.toBe("very-strong");
  });

  test("72 caracteres no la cuelgan", async () => {
    const started = Date.now();
    await rate("a1!".repeat(24));
    expect(Date.now() - started).toBeLessThan(2000);
  });
});

type Values = { email: string; password: string };

const passes: Resolver<Values> = async (values) => ({ values, errors: {} });

const options = {
  fields: {},
  shouldUseNativeValidation: false,
} as Parameters<Resolver<Values>>[2];

describe("withStrongPassword", () => {
  test("una débil no se envía, con el mensaje en su campo", async () => {
    const resolver = withStrongPassword(passes, "password");
    const r = await resolver(
      { email: "rosa@ejemplo.test", password: "perro123" },
      undefined,
      options,
    );
    expect(r.errors).toEqual({
      password: {
        type: "weak",
        message: "Elegí una contraseña más segura.",
      },
    });
    expect(r.values).toEqual({});
  });

  test("una segura pasa", async () => {
    const resolver = withStrongPassword(passes, "password");
    const values = {
      email: "rosa@ejemplo.test",
      password: "mate con bizcochitos",
    };
    const r = await resolver(values, undefined, options);
    expect(r).toEqual({ values, errors: {} });
  });

  test("si el campo ya tiene un error, queda ese", async () => {
    const short: Resolver<Values> = async () => ({
      values: {},
      errors: { password: { type: "too_small", message: "Muy corta." } },
    });
    const r = await withStrongPassword(short, "password")(
      { email: "", password: "abc" },
      undefined,
      options,
    );
    expect(r.errors).toEqual({
      password: { type: "too_small", message: "Muy corta." },
    });
  });

  test("usa los datos del formulario como palabras fáciles de adivinar", async () => {
    const resolver = withStrongPassword(passes, "password", (v) => [v.email]);
    const r = await resolver(
      { email: "rosapereyra@ejemplo.test", password: "rosapereyra77" },
      undefined,
      options,
    );
    expect(r.errors).toHaveProperty("password");
  });
});

describe("si el medidor no carga", () => {
  afterEach(() => {
    vi.doUnmock("@zxcvbn-ts/core");
    vi.resetModules();
  });

  test("no bloquea el envío: decide el servidor", async () => {
    vi.resetModules();
    vi.doMock("@zxcvbn-ts/core", () => {
      throw new Error("sin red");
    });
    const { withStrongPassword: fresh } =
      await import("@/lib/password-strength");

    const values = { email: "rosa@ejemplo.test", password: "perro123" };
    const r = await fresh(passes, "password")(values, undefined, options);
    expect(r).toEqual({ values, errors: {} });
  });
  test("si tarda, el envío sigue sin esperarlo", async () => {
    vi.resetModules();
    vi.useFakeTimers();
    // La descarga de los diccionarios que no termina nunca.
    vi.doMock("@zxcvbn-ts/core", () => new Promise(() => {}));
    const { withStrongPassword: fresh, STRENGTH_TIMEOUT_MS } =
      await import("@/lib/password-strength");

    const values = { email: "rosa@ejemplo.test", password: "perro123" };
    const pending = fresh(passes, "password")(values, undefined, options);
    await vi.advanceTimersByTimeAsync(STRENGTH_TIMEOUT_MS);
    expect(await pending).toEqual({ values, errors: {} });
    vi.useRealTimers();
  });
});
