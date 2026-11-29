import type { Anchor, Mode } from "@/modules/media/watermark-layers";

/** Una capa en pantalla: lo que se guarda más una clave local para React, que no viaja. */
export type ScreenLayer = {
  key: string;
  imageId: string;
  mode: Mode;
  anchor: Anchor;
  sizePct: number;
  marginPct: number;
  opacityPct: number;
};

export type SavableLayer = Omit<ScreenLayer, "key">;

export function withoutKey(layer: ScreenLayer): SavableLayer {
  return {
    imageId: layer.imageId,
    mode: layer.mode,
    anchor: layer.anchor,
    sizePct: layer.sizePct,
    marginPct: layer.marginPct,
    opacityPct: layer.opacityPct,
  };
}

/** Con qué arranca una capa nueva: el logo en la esquina, a media opacidad. */
export function newLayer(imageId: string): ScreenLayer {
  return {
    key: crypto.randomUUID(),
    imageId,
    mode: "posicion",
    anchor: "abajo-derecha",
    sizePct: 20,
    marginPct: 3,
    opacityPct: 50,
  };
}

/** El fondo a cuadros que dice «acá es transparente». */
export const CHECKERBOARD: React.CSSProperties = {
  backgroundImage:
    "repeating-conic-gradient(var(--border) 0 25%, var(--surface) 0 50%)",
  backgroundSize: "12px 12px",
};
