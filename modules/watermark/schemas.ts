import { z } from "zod";

import { ANCLAS, MAXIMO_DE_CAPAS, MODOS } from "@/modules/media/capas-de-marca";

/** Los topes son los mismos CHECK de `watermark_layers`: acá dan un mensaje, en la base un error. */
export const layer = z.object({
  imageId: z.uuid(),
  mode: z.enum(MODOS),
  anchor: z.enum(ANCLAS),
  sizePct: z.number().int().min(5).max(100),
  marginPct: z.number().int().min(0).max(20),
  opacityPct: z.number().int().min(5).max(100),
});

export const layers = z
  .array(layer)
  .max(MAXIMO_DE_CAPAS, `Entran hasta ${MAXIMO_DE_CAPAS} capas.`);

export const saveLayersInput = z.object({ layers });
export const watermarkSwitchInput = z.object({ enabled: z.boolean() });
export const imageIdInput = z.object({ id: z.uuid() });
