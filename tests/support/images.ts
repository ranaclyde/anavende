import sharp from "sharp";

import { getStorage } from "@/lib/storage";

/**
 * La misma instancia que usa la aplicación (`getStorage()` la cachea): el
 * test de «sin huérfanos» le rompe `put`, y en otra instancia el fallo no
 * llegaría al código que se prueba.
 */
export const storage = getStorage();

/** Con ruido y no de un color: un color plano se comprime a casi nada. */
export async function png(width = 300, height = 200): Promise<Buffer> {
  const pixels = Buffer.allocUnsafe(width * height * 3);
  for (let i = 0; i < pixels.length; i++) {
    pixels[i] = Math.floor(Math.random() * 256);
  }
  return sharp(pixels, { raw: { width, height, channels: 3 } })
    .png()
    .toBuffer();
}

export async function jpeg(
  width = 300,
  height = 200,
  quality = 90,
): Promise<Buffer> {
  const pixels = Buffer.allocUnsafe(width * height * 3);
  for (let i = 0; i < pixels.length; i++) {
    pixels[i] = Math.floor(Math.random() * 256);
  }
  return sharp(pixels, { raw: { width, height, channels: 3 } })
    .jpeg({ quality })
    .toBuffer();
}

/** Por la URL pública y no por la API de Storage: es la que usa el navegador. */
export async function exists(key: string): Promise<boolean> {
  const r = await fetch(storage.publicUrl(key), { method: "HEAD" });
  return r.ok;
}
