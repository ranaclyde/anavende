import { describe, expect, test } from "vitest";

import { markdownNodes, sanitizeMarkdown } from "@/modules/content/markdown";
import { splitAtSellerShortcut } from "@/modules/content/seller-shortcut";

// RF-29, #246. El texto pasa por el sanitizador, como lo guarda el panel.
const kinds = (markdown: string) =>
  splitAtSellerShortcut(markdownNodes(sanitizeMarkdown(markdown))).map(
    (s) => s.kind,
  );

describe("el atajo [quien-vende]", () => {
  test("solo en una línea, parte el texto en dos con la tarjeta en el medio", () => {
    expect(kinds("Antes\n\n[quien-vende]\n\nDespués")).toEqual([
      "text",
      "seller",
      "text",
    ]);
  });

  test("con espacios alrededor, también", () => {
    expect(kinds("Antes\n\n   [quien-vende]   \n\nDespués")).toEqual([
      "text",
      "seller",
      "text",
    ]);
  });

  test("tal como lo deja la migración, con la barra", () => {
    expect(kinds("\\[quien-vende]")).toEqual(["seller"]);
  });

  test("en negrita queda como texto", () => {
    expect(kinds("**[quien-vende]**")).toEqual(["text"]);
  });

  test("dentro de una frase queda como texto", () => {
    expect(kinds("Los datos: [quien-vende] y nada más")).toEqual(["text"]);
  });

  test("dos atajos, dos tarjetas", () => {
    expect(kinds("[quien-vende]\n\nMedio\n\n[quien-vende]")).toEqual([
      "seller",
      "text",
      "seller",
    ]);
  });

  test("sin atajo, el texto entero", () => {
    expect(kinds("Hola\n\nChau")).toEqual(["text"]);
  });
});
