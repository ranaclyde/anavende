import type { BlockContent } from "mdast";

// RF-29: un párrafo que dice solo esto muestra la tarjeta de quién vende. No
// es Markdown: para el sanitizador sigue siendo texto (TECHNICAL-SPEC §5.9).

export const SELLER_SHORTCUT = "[quien-vende]";

export type LegalSegment =
  { kind: "text"; nodes: BlockContent[] } | { kind: "seller" };

function isShortcut(node: BlockContent): boolean {
  if (node.type !== "paragraph" || node.children.length !== 1) return false;
  const [child] = node.children;
  return child.type === "text" && child.value.trim() === SELLER_SHORTCUT;
}

export function splitAtSellerShortcut(nodes: BlockContent[]): LegalSegment[] {
  const segments: LegalSegment[] = [];
  let text: BlockContent[] = [];

  for (const node of nodes) {
    if (!isShortcut(node)) {
      text.push(node);
      continue;
    }
    if (text.length) segments.push({ kind: "text", nodes: text });
    segments.push({ kind: "seller" });
    text = [];
  }
  if (text.length) segments.push({ kind: "text", nodes: text });

  return segments;
}
