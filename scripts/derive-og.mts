/**
 * Genera la imagen de vista previa del sitio (RNF-04), derivada del logo.
 *
 * Vive en `public/` y no en `app/opengraph-image.png`: Next pisa `openGraph`
 * campo por campo, y las pantallas que declaran el suyo perdían la imagen.
 * Se nombra una vez en `OPEN_GRAPH_BASE`.
 *
 *   npx tsx scripts/derive-og.mts
 */
import { stat } from "node:fs/promises";

import sharp from "sharp";

import { markSvg } from "../lib/logo";

const WIDTH = 1200;
const HEIGHT = 630;

/** `--brand` de DESIGN-REFERENCE §3.1. */
const BURGUNDY = { r: 0x83, g: 0x28, b: 0x33, alpha: 1 };

const LOGO_HEIGHT = 280;

const TARGET = "public/marca/og.png";

const logo = await sharp(Buffer.from(markSvg("#ffffff")), {
  density: 300,
})
  .resize({ height: LOGO_HEIGHT })
  .toBuffer();

await sharp({
  create: { width: WIDTH, height: HEIGHT, channels: 4, background: BURGUNDY },
})
  .composite([{ input: logo, gravity: "center" }])
  .png({ compressionLevel: 9 })
  .toFile(TARGET);

const { size } = await stat(TARGET);
console.log(`${TARGET} — ${WIDTH}x${HEIGHT}, ${Math.round(size / 1024)} KB`);
