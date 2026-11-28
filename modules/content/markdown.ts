import "server-only";

import { fromMarkdown } from "mdast-util-from-markdown";
import type { Options as FromMarkdownOptions } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { toMarkdown } from "mdast-util-to-markdown";
import { gfm } from "micromark-extension-gfm";
import type { BlockContent, Nodes, PhrasingContent, Root } from "mdast";

// La lista blanca de TECHNICAL-SPEC §16: párrafo, salto, negrita, cursiva,
// listas y un nivel de subtítulo. Se filtra al guardar y al renderizar.
// Lo que se descarta no siempre se borra: un enlace pierde el enlace y conserva
// las palabras.

export { TEXT_LIMIT } from "@/modules/content/limits";

/** El producto es el `h1` de la ficha y «Descripción» el `h2`. */
const SUBHEADING_DEPTH = 3;

/**
 * `description_text` (§5.4) quita `* _ #` para buscar, así que se emite solo
 * con esos marcadores. La viñeta `-` es a propósito: no molesta a la búsqueda.
 */
const OUTPUT_OPTIONS = {
  bullet: "-",
  emphasis: "*",
  strong: "*",
  fences: false,
  rule: "-",
} as const;

// Dos funciones, bloque y línea, para que el tipo impida meter un bloque
// adentro de una negrita.

function inline(nodes: readonly Nodes[]): PhrasingContent[] {
  const output: PhrasingContent[] = [];

  for (const node of nodes) {
    switch (node.type) {
      case "text":
      case "break":
        output.push(node);
        break;

      case "strong":
      case "emphasis":
        output.push({ type: node.type, children: inline(node.children) });
        break;

      // Se desenvuelven: el formato se va, las palabras quedan.
      case "link":
      case "linkReference":
      case "delete":
        output.push(...inline(node.children));
        break;

      case "inlineCode":
        output.push({ type: "text", value: node.value });
        break;

      // Imágenes, HTML crudo y lo demás: no hay texto que rescatar.
      default:
        break;
    }
  }

  return output;
}

function blocks(nodes: readonly Nodes[]): BlockContent[] {
  const output: BlockContent[] = [];

  for (const node of nodes) {
    switch (node.type) {
      case "paragraph": {
        const inlineNodes = inline(node.children);
        // Un párrafo que solo tenía una imagen queda vacío.
        if (inlineNodes.length)
          output.push({ type: "paragraph", children: inlineNodes });
        break;
      }

      case "heading": {
        const inlineNodes = inline(node.children);
        if (inlineNodes.length) {
          output.push({
            type: "heading",
            depth: SUBHEADING_DEPTH,
            children: inlineNodes,
          });
        }
        break;
      }

      case "list": {
        const items = node.children
          .map((item) => ({
            type: "listItem" as const,
            // `checked` se pierde a propósito: la lista de tareas es GFM y
            // no está en la lista blanca.
            spread: item.spread,
            children: blocks(item.children),
          }))
          .filter((item) => item.children.length);

        if (items.length) {
          output.push({
            type: "list",
            ordered: node.ordered,
            start: node.start,
            spread: node.spread,
            children: items,
          });
        }
        break;
      }

      case "blockquote":
        output.push(...blocks(node.children));
        break;

      case "code":
        if (node.value.trim()) {
          output.push({
            type: "paragraph",
            children: [{ type: "text", value: node.value }],
          });
        }
        break;

      // Tablas, HTML y lo que sume una extensión futura. La tabla se borra
      // entera: el editor es visual y la vendedora la ve desaparecer.
      default:
        break;
    }
  }

  return output;
}

type MdDocument = Root & { children: BlockContent[] };

/**
 * Se parsea con GFM aunque no esté en la lista blanca: para descartar una
 * tabla hay que verla, o sale como párrafo con los pipes a la vista. Al
 * serializar no va `gfmToMarkdown`: del filtro no sale ningún nodo de GFM.
 */
const PARSE_OPTIONS: FromMarkdownOptions = {
  extensions: [gfm()],
  mdastExtensions: [gfmFromMarkdown()],
};

function tree(markdown: string): MdDocument {
  return {
    type: "root",
    children: blocks(fromMarkdown(markdown, PARSE_OPTIONS).children),
  };
}

/** Al guardar. */
export function sanitizeMarkdown(markdown: string): string {
  // `toMarkdown` cierra con un salto: una descripción vacía quedaría `"\n"`.
  return toMarkdown(tree(markdown), OUTPUT_OPTIONS).trim();
}

/** Al renderizar, como elementos de React: nunca pasa por HTML. */
export function markdownNodes(markdown: string): BlockContent[] {
  return tree(markdown).children;
}

/**
 * Caracteres de texto, sin la sintaxis. No suma los saltos entre bloques y el
 * editor sí, a propósito: el servidor cuenta menos, así acepta todo lo que el
 * editor aceptó.
 */
export function textLength(markdown: string): number {
  let total = 0;

  const walk = (node: Nodes) => {
    if (node.type === "text") total += node.value.length;
    if ("children" in node) node.children.forEach(walk);
  };

  tree(markdown).children.forEach(walk);
  return total;
}
