import { randomUUID } from "node:crypto";

import { describe, expect, test } from "vitest";

import { parsePending } from "@/modules/cart/pending";
import { MAX_PER_ITEM } from "@/modules/cart/schemas";

/**
 * Cómo se lee la compra pendiente que vuelve del navegador (RF-08). La cookie
 * es `httpOnly`, pero una extensión o un cliente escrito a mano pueden mandar
 * cualquier cosa: un valor que no pasa el esquema se ignora en silencio, y la
 * ficha se dibuja con su botón de siempre.
 */
const variantId = randomUUID();

describe("una nota que se puede usar", () => {
  test("vuelve tal como se guardó", () => {
    expect(parsePending(JSON.stringify({ variantId, cantidad: 3 }))).toEqual({
      variantId,
      cantidad: 3,
    });
  });

  test("el tope por renglón entra justo", () => {
    expect(
      parsePending(JSON.stringify({ variantId, cantidad: MAX_PER_ITEM })),
    ).toEqual({ variantId, cantidad: MAX_PER_ITEM });
  });
});

describe("una nota que no sirve se ignora", () => {
  test("sin cookie no hay nada pendiente", () => {
    expect(parsePending(undefined)).toBeNull();
    expect(parsePending("")).toBeNull();
  });

  test("lo que no es JSON no rompe la ficha", () => {
    expect(parsePending("{esto no es json")).toBeNull();
    expect(parsePending("null")).toBeNull();
    expect(parsePending("[]")).toBeNull();
  });

  test("un id que no es un uuid no llega a la base", () => {
    expect(
      parsePending(JSON.stringify({ variantId: "1 OR 1=1", cantidad: 1 })),
    ).toBeNull();
  });

  test("una cantidad fuera de rango no se recorta, se descarta", () => {
    // Recortar sería agregar algo distinto de lo que se pidió, sin decirlo.
    for (const quantity of [0, -5, 1.5, MAX_PER_ITEM + 1, "2", null]) {
      expect(parsePending(JSON.stringify({ variantId, quantity }))).toBeNull();
    }
  });

  test("le falta la mitad", () => {
    expect(parsePending(JSON.stringify({ variantId }))).toBeNull();
    expect(parsePending(JSON.stringify({ cantidad: 2 }))).toBeNull();
  });
});
