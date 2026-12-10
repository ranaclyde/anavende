import { describe, expect, test, vi } from "vitest";
import { z } from "zod";

import type { ActionErr } from "@/lib/action";
import { applyServerErrors } from "@/lib/form";

/** El error tal como lo arma `lib/action.ts` cuando el esquema rechaza. */
function rejected(schema: z.ZodType, value: unknown): ActionErr {
  const result = schema.safeParse(value);
  if (result.success) throw new Error("El valor tenía que fallar.");
  return {
    ok: false,
    code: "VALIDATION",
    message: "Revisá los datos: hay algo que no está bien.",
    details: { fields: z.treeifyError(result.error) },
  };
}

describe("applyServerErrors (TS §6.4)", () => {
  test("un error de campo va a su campo, con foco", () => {
    const setError = vi.fn();
    applyServerErrors(
      setError,
      rejected(z.object({ name: z.string().min(2, "Muy corto.") }), {
        name: "a",
      }),
    );

    expect(setError).toHaveBeenCalledTimes(1);
    expect(setError).toHaveBeenCalledWith(
      "name",
      { type: "server", message: "Muy corto." },
      { shouldFocus: true },
    );
  });

  test("los anidados llevan la ruta con puntos", () => {
    const setError = vi.fn();
    applyServerErrors(
      setError,
      rejected(
        z.object({
          address: z.object({ street: z.string().min(1, "Poné la calle.") }),
          rows: z.array(
            z.object({ quantity: z.number().min(1, "Al menos una.") }),
          ),
        }),
        { address: { street: "" }, rows: [{ quantity: 1 }, { quantity: 0 }] },
      ),
    );

    const paths = setError.mock.calls.map((call) => call[0]);
    expect(paths).toEqual(["address.street", "rows.1.quantity"]);
    expect(setError).toHaveBeenCalledWith(
      "rows.1.quantity",
      { type: "server", message: "Al menos una." },
      undefined,
    );
  });

  test("solo el primero lleva foco", () => {
    const setError = vi.fn();
    applyServerErrors(
      setError,
      rejected(
        z.object({ a: z.string().min(1, "A"), b: z.string().min(1, "B") }),
        {
          a: "",
          b: "",
        },
      ),
    );

    expect(setError.mock.calls.map((call) => call[2])).toEqual([
      { shouldFocus: true },
      undefined,
    ]);
  });

  test("un error del objeto entero, sin campo, va arriba con su mensaje", () => {
    const setError = vi.fn();
    applyServerErrors(
      setError,
      rejected(
        z.object({ a: z.string() }).refine(() => false, "No se puede."),
        { a: "x" },
      ),
    );

    expect(setError).toHaveBeenCalledWith("root.server", {
      type: "server",
      message: "No se puede.",
    });
  });

  test("sin árbol de campos, el mensaje va a root.server", () => {
    const setError = vi.fn();
    applyServerErrors(setError, {
      ok: false,
      code: "INTERNAL",
      message: "Algo salió mal.",
    });

    expect(setError).toHaveBeenCalledTimes(1);
    expect(setError).toHaveBeenCalledWith("root.server", {
      type: "server",
      message: "Algo salió mal.",
    });
  });

  test("lo que no está en pantalla también sale arriba", () => {
    const setError = vi.fn();
    applyServerErrors(
      setError,
      rejected(
        z.object({
          name: z.string().min(2, "Muy corto."),
          address: z.object({ city: z.string().min(1, "Falta la ciudad.") }),
        }),
        { name: "a", address: { city: "" } },
      ),
      (path) => !path.startsWith("address"),
    );

    expect(setError).toHaveBeenCalledWith(
      "name",
      { type: "server", message: "Muy corto." },
      { shouldFocus: true },
    );
    expect(setError).toHaveBeenCalledWith("root.server", {
      type: "server",
      message: "Falta la ciudad.",
    });
  });
});
