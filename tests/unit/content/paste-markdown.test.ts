import { ListItemNode, ListNode } from "@lexical/list";
import { $convertToMarkdownString } from "@lexical/markdown";
import { $isHeadingNode, HeadingNode } from "@lexical/rich-text";
import { $getRoot, createEditor } from "lexical";
import type { Nodes } from "mdast";
import { describe, expect, test } from "vitest";

import {
  $nodesFromMarkdown,
  looksLikeMarkdown,
  TRANSFORMERS,
} from "@/components/admin/products/format";
import { markdownNodes, sanitizeMarkdown } from "@/modules/content/markdown";

/**
 * Pegar Markdown escrito como texto en el editor de la descripción — RF-15.
 *
 * El editor corre sin DOM: la conversión es la misma, y lo que se compara es
 * lo que se guardaría (`TRANSFORMERS`) y qué bloques quedaron.
 */

function paste(text: string) {
  const editor = createEditor({
    nodes: [HeadingNode, ListNode, ListItemNode],
    onError(error) {
      throw error;
    },
  });

  editor.update(
    () => {
      $getRoot()
        .clear()
        .append(...$nodesFromMarkdown(text));
    },
    { discrete: true },
  );

  return editor.getEditorState().read(() => ({
    saved: $convertToMarkdownString(TRANSFORMERS),
    blocks: $getRoot()
      .getChildren()
      .map((node) => ($isHeadingNode(node) ? node.getTag() : node.getType())),
  }));
}

function visibleText(nodes: readonly Nodes[]): string {
  return nodes
    .map((node) =>
      node.type === "text"
        ? node.value
        : "children" in node
          ? visibleText(node.children)
          : "",
    )
    .join("");
}

describe("qué texto se convierte al pegar", () => {
  test.each([
    ["negrita con asteriscos", "Esto es **importante**."],
    ["negrita con guion bajo", "Esto es __importante__."],
    ["cursiva con asterisco", "Esto es *suave*."],
    ["cursiva con guion bajo", "Esto es _suave_."],
    ["negrita que cruza un salto de línea", "**una frase\nlarga** y sigue"],
    ["viñetas con guion", "- Cable\n- Mouse"],
    ["viñetas con asterisco", "* Cable\n* Mouse"],
    ["lista numerada", "1. Abrir la caja\n2. Enchufar"],
    ["subtítulo", "### Qué trae"],
  ])("%s", (_, text) => {
    expect(looksLikeMarkdown(text)).toBe(true);
  });

  test.each([
    ["renglones sueltos, como de WhatsApp", "Incluye:\nCable\nMouse"],
    ["una cuenta", "5*3*2 y 2 * 3 * 4"],
    ["un nombre de archivo", "manual_de_uso_v2.pdf"],
    ["un guion en el medio", "Precio $10.000 - envío gratis"],
    ["un porcentaje al principio", "-10% de descuento"],
    ["un enlace", "[la web](https://example.com)"],
    ["un énfasis que cruza párrafos", "Uno _a\n\nb_ dos y **c\n\nd**"],
  ])("%s, no", (_, text) => {
    expect(looksLikeMarkdown(text)).toBe(false);
  });
});

describe("cómo queda lo pegado", () => {
  test("el ejemplo que no andaba: negrita en un párrafo cortado en renglones", () => {
    const { saved, blocks } = paste(
      "**Ningún valor secreto va en este documento ni en ningún otro archivo del\n" +
        "repositorio, que es público.** Acá están los nombres de las variables y dónde\n" +
        "se cargan; los valores viven en Coolify y en el servidor de datos.",
    );

    expect(blocks).toEqual(["paragraph"]);
    expect(saved).toBe(
      "**Ningún valor secreto va en este documento ni en ningún otro archivo del " +
        "repositorio, que es público.** Acá están los nombres de las variables y dónde " +
        "se cargan; los valores viven en Coolify y en el servidor de datos.",
    );
  });

  test("los guiones son viñetas", () => {
    expect(paste("- Cable USB-C\n- Mouse\n- Manual")).toEqual({
      blocks: ["list"],
      saved: "- Cable USB-C\n- Mouse\n- Manual",
    });
  });

  test("un renglón antes de la lista queda como párrafo aparte", () => {
    expect(paste("Incluye:\n- Cable\n- Mouse")).toEqual({
      blocks: ["paragraph", "list"],
      saved: "Incluye:\n\n- Cable\n- Mouse",
    });
  });

  test("la numerada sigue numerada", () => {
    expect(paste("1. Abrir la caja\n2. Enchufar").saved).toBe(
      "1. Abrir la caja\n2. Enchufar",
    );
  });

  test("con guion bajo se guarda con asteriscos, como lo escribe el editor", () => {
    expect(paste("Es __muy__ _liviano_ y ___rápido___").saved).toBe(
      "Es **muy** *liviano* y ***rápido***",
    );
  });

  test("cualquier nivel de título pasa a ser el subtítulo", () => {
    expect(paste("# Qué trae\nTodo **nuevo**")).toEqual({
      blocks: ["h3", "paragraph"],
      saved: "### Qué trae\n\nTodo **nuevo**",
    });
  });

  test("una línea en blanco separa párrafos", () => {
    expect(paste("Uno **fuerte**\n\nDos").blocks).toEqual([
      "paragraph",
      "paragraph",
    ]);
  });

  test("lo que no está en la lista blanca queda como texto, también en la tienda", () => {
    const stored = sanitizeMarkdown(
      paste("Ver **esto**: [la web](https://example.com)").saved,
    );

    expect(visibleText(markdownNodes(stored))).toBe(
      "Ver esto: [la web](https://example.com)",
    );
  });
});
