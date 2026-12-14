import { AuthApiError, AuthWeakPasswordError } from "@supabase/supabase-js";
import { describe, expect, test } from "vitest";

import { weakPasswordMessage } from "@/modules/users/weak-password";

/**
 * GoTrue rechaza una contraseña con `weak_password` y dice el motivo. Cada
 * motivo tiene su mensaje, y una filtrada se nombra aunque venga con otro.
 */

const weak = (reasons: string[]) =>
  new AuthWeakPasswordError(
    "Password is known to be weak",
    422,
    reasons as never,
  );

describe("weakPasswordMessage", () => {
  test("filtrada", () => {
    expect(weakPasswordMessage(weak(["pwned"]))).toBe(
      "Esta contraseña apareció en una filtración de datos. Elegí otra.",
    );
  });

  test("corta", () => {
    expect(weakPasswordMessage(weak(["length"]))).toBe(
      "La contraseña tiene que tener al menos 8 caracteres.",
    );
  });

  test("le faltan caracteres de algún grupo", () => {
    expect(weakPasswordMessage(weak(["characters"]))).toBe(
      "Esa contraseña es muy fácil de adivinar. Probá con una más larga.",
    );
  });

  test("filtrada y corta: gana la filtración", () => {
    expect(weakPasswordMessage(weak(["length", "pwned"]))).toBe(
      "Esta contraseña apareció en una filtración de datos. Elegí otra.",
    );
  });

  test("sin motivo: el mensaje general", () => {
    expect(
      weakPasswordMessage(new AuthApiError("weak", 422, "weak_password")),
    ).toBe("Esa contraseña es muy fácil de adivinar. Probá con una más larga.");
  });
});
