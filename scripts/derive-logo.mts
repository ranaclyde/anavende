/**
 * Saca del logo en trazos (`lib/logo.ts`) los archivos que no pueden
 * dibujarlo en línea (DESIGN-REFERENCE §2.3).
 *
 *   public/marca/isotipo.svg         el isotipo, burdeos sobre transparente
 *   public/marca/logo.png            el mismo, 512×512 (datos estructurados)
 *   public/marca/logo-horizontal.png isotipo y palabra, para los correos
 *   app/favicon.ico                  16, 32 y 48 px
 *
 * Después de correrlo, `derive-og.mts`.
 *
 *   npx tsx scripts/derive-logo.mts
 */
import { writeFile } from "node:fs/promises";

import sharp from "sharp";

import { markSvg, horizontalSvg } from "../lib/logo";

/** `--brand` de DESIGN-REFERENCE §3.1. */
const BURGUNDY = "#832833";

/** Un .ico con PNG adentro. */
async function ico(sizes: number[]) {
  const pngs = await Promise.all(
    sizes.map((size) =>
      sharp(Buffer.from(markSvg(BURGUNDY)), { density: 600 })
        .resize(size, size)
        .png()
        .toBuffer(),
    ),
  );
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  sizes.forEach((size, i) => {
    const o = 6 + 16 * i;
    header.writeUInt8(size % 256, o);
    header.writeUInt8(size % 256, o + 1);
    header.writeUInt16LE(1, o + 4);
    header.writeUInt16LE(32, o + 6);
    header.writeUInt32LE(pngs[i].length, o + 8);
    header.writeUInt32LE(offset, o + 12);
    offset += pngs[i].length;
  });
  return Buffer.concat([header, ...pngs]);
}

await writeFile("public/marca/isotipo.svg", markSvg(BURGUNDY));

await sharp(Buffer.from(markSvg(BURGUNDY)), { density: 300 })
  .resize(512, 512)
  .png({ compressionLevel: 9 })
  .toFile("public/marca/logo.png");

// El correo la muestra a 40 px: al doble, para pantallas de alta densidad.
await sharp(Buffer.from(horizontalSvg(BURGUNDY)), { density: 300 })
  .resize({ height: 80 })
  .png({ compressionLevel: 9 })
  .toFile("public/marca/logo-horizontal.png");

await writeFile("app/favicon.ico", await ico([16, 32, 48]));

console.log("isotipo.svg, logo.png, logo-horizontal.png y favicon.ico listos");
