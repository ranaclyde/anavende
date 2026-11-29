// Aparte de `watermark.ts`, que usa sharp y es solo del servidor: el
// panel necesita estas listas en el navegador.

export const MODES = ["posicion", "cubrir", "estirar", "mosaico"] as const;
export type Mode = (typeof MODES)[number];

export const ANCHORS = [
  "arriba-izquierda",
  "arriba",
  "arriba-derecha",
  "izquierda",
  "centro",
  "derecha",
  "abajo-izquierda",
  "abajo",
  "abajo-derecha",
] as const;
export type Anchor = (typeof ANCHORS)[number];

export const MAX_LAYERS = 4;

export type Layer = {
  mode: Mode;
  anchor: Anchor;
  sizePct: number;
  marginPct: number;
  opacityPct: number;
};
