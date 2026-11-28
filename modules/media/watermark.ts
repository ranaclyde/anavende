import "server-only";

import sharp, { type OverlayOptions, type Sharp } from "sharp";

// La única implementación de la marca (TECHNICAL-SPEC §9.6): la usan la subida
// y la vista previa, para que lo que se ve sea lo que se guarda.

export {
  ANCHORS,
  MAX_LAYERS,
  MODES,
  type Anchor,
  type Layer,
  type Mode,
} from "@/modules/media/watermark-layers";
import type { Anchor, Layer } from "@/modules/media/watermark-layers";

export type ReadyLayer = Layer & { image: Buffer };

type Canvas = { width: number; height: number };

/** El margen se respeta contra el borde del ancla; en el eje libre, centrada. */
export function place(
  anchor: Anchor,
  layer: { w: number; h: number },
  canvas: Canvas,
  margin: number,
): { left: number; top: number } {
  const horizontal = anchor.endsWith("izquierda")
    ? "inicio"
    : anchor.endsWith("derecha")
      ? "fin"
      : "medio";
  const vertical = anchor.startsWith("arriba")
    ? "inicio"
    : anchor.startsWith("abajo")
      ? "fin"
      : "medio";

  const offsetOn = (
    axis: "inicio" | "medio" | "fin",
    total: number,
    extent: number,
  ) =>
    axis === "inicio"
      ? margin
      : axis === "fin"
        ? total - extent - margin
        : Math.round((total - extent) / 2);

  return {
    left: Math.max(0, offsetOn(horizontal, canvas.width, layer.w)),
    top: Math.max(0, offsetOn(vertical, canvas.height, layer.h)),
  };
}

/** Devuelve RGBA crudo: `composite` lo pega sin volver a decodificar. */
async function prepareLayer(
  layer: ReadyLayer,
  canvas: Canvas,
): Promise<OverlayOptions> {
  const margin = Math.round((canvas.width * layer.marginPct) / 100);
  const requestedWidth = Math.max(
    1,
    Math.round((canvas.width * layer.sizePct) / 100),
  );

  const base = sharp(layer.image).ensureAlpha();
  const resized =
    layer.mode === "cubrir"
      ? base.resize(canvas.width, canvas.height, { fit: "cover" })
      : layer.mode === "estirar"
        ? base.resize(canvas.width, canvas.height, { fit: "fill" })
        : layer.mode === "mosaico"
          ? base.resize({ width: requestedWidth })
          : // En `posicion` la capa no puede salirse del lienzo.
            base.resize({
              width: Math.max(
                1,
                Math.min(requestedWidth, canvas.width - 2 * margin),
              ),
              height: Math.max(1, canvas.height - 2 * margin),
              fit: "inside",
            });

  const { data, info } = await resized
    .raw()
    .toBuffer({ resolveWithObject: true });

  if (layer.opacityPct < 100) {
    const factor = layer.opacityPct / 100;
    for (let i = 3; i < data.length; i += 4) {
      data[i] = Math.round(data[i] * factor);
    }
  }

  const raw = { width: info.width, height: info.height, channels: 4 as const };

  if (layer.mode === "mosaico") {
    return { input: data, raw, tile: true, gravity: "northwest" };
  }
  if (layer.mode === "posicion") {
    const { left, top } = place(
      layer.anchor,
      { w: info.width, h: info.height },
      canvas,
      margin,
    );
    return { input: data, raw, left, top };
  }
  return { input: data, raw, left: 0, top: 0 };
}

/**
 * Recibe la versión en píxeles crudos: sharp aplica `composite` después de
 * `resize` en un mismo pipeline, pero cada capa depende del tamaño final.
 * La primera capa queda abajo.
 */
export async function applyWatermark(
  version: {
    data: Buffer;
    info: { width: number; height: number; channels: number };
  },
  layers: readonly ReadyLayer[],
): Promise<Sharp> {
  const canvas = { width: version.info.width, height: version.info.height };
  const raw = {
    width: version.info.width,
    height: version.info.height,
    channels: version.info.channels as 1 | 2 | 3 | 4,
  };

  // Una tras otra y no en paralelo: cada una tiene su pico de memoria.
  const overlays: OverlayOptions[] = [];
  for (const layer of layers) {
    overlays.push(await prepareLayer(layer, canvas));
  }

  return sharp(version.data, { raw }).composite(overlays);
}
