import sharp from "sharp";
import { describe, expect, test } from "vitest";

import {
  applyWatermark,
  place,
  type ReadyLayer,
} from "@/modules/media/watermark";
import { processImage } from "@/modules/media/process";

/**
 * La composición de la marca de agua (RF-39, TECHNICAL-SPEC §9.6), sin Storage
 * ni base: recibe los bytes ya leídos y se miran píxeles.
 */

/** Una foto gris parejo: cualquier píxel que no sea gris lo puso la marca. */
async function grayPhoto(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 128, g: 128, b: 128 },
    },
  })
    .jpeg({ quality: 95 })
    .toBuffer();
}

/** Un cuadrado rojo opaco, la capa más fácil de encontrar. */
async function redSquare(side = 100): Promise<Buffer> {
  return sharp({
    create: {
      width: side,
      height: side,
      channels: 4,
      background: { r: 255, g: 0, b: 0, alpha: 1 },
    },
  })
    .png()
    .toBuffer();
}

const layer = (
  changes: Partial<ReadyLayer> & { image: Buffer },
): ReadyLayer => ({
  mode: "posicion",
  anchor: "abajo-derecha",
  sizePct: 20,
  marginPct: 0,
  opacityPct: 100,
  ...changes,
});

/** El color de un píxel de un buffer codificado. */
async function pixel(
  image: Buffer,
  x: number,
  y: number,
): Promise<{ r: number; g: number; b: number }> {
  const { data, info } = await sharp(image)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const i = (y * info.width + x) * info.channels;
  return { r: data[i], g: data[i + 1], b: data[i + 2] };
}

const isRed = (p: { r: number; g: number; b: number }) =>
  p.r > 200 && p.g < 60 && p.b < 60;
const isGray = (p: { r: number; g: number; b: number }) =>
  Math.abs(p.r - 128) < 12 &&
  Math.abs(p.g - 128) < 12 &&
  Math.abs(p.b - 128) < 12;

describe("dónde cae una capa en una posición", () => {
  const canvas = { width: 1000, height: 600 };
  const size = { w: 200, h: 100 };

  test.each([
    ["arriba-izquierda", 30, 30],
    ["arriba", 400, 30],
    ["arriba-derecha", 770, 30],
    ["izquierda", 30, 250],
    ["centro", 400, 250],
    ["derecha", 770, 250],
    ["abajo-izquierda", 30, 470],
    ["abajo", 400, 470],
    ["abajo-derecha", 770, 470],
  ] as const)("%s", (anchor, left, top) => {
    expect(place(anchor, size, canvas, 30)).toEqual({ left, top });
  });

  test("nunca queda afuera del lienzo", () => {
    expect(place("abajo-derecha", { w: 1000, h: 600 }, canvas, 30)).toEqual({
      left: 0,
      top: 0,
    });
  });
});

describe("la composición", () => {
  test("el tamaño es un porcentaje del ancho de la versión", async () => {
    const version = await sharp(await grayPhoto(1000, 500))
      .raw()
      .toBuffer({ resolveWithObject: true });
    const output = await (
      await applyWatermark(version, [
        layer({
          image: await redSquare(),
          sizePct: 10,
          anchor: "arriba-izquierda",
        }),
      ])
    )
      .png()
      .toBuffer();

    // 10% de 1000 = un cuadrado de 100px desde la esquina.
    expect(isRed(await pixel(output, 5, 5))).toBe(true);
    expect(isRed(await pixel(output, 95, 95))).toBe(true);
    expect(isGray(await pixel(output, 105, 105))).toBe(true);
  });

  test("la opacidad mezcla la capa con la foto", async () => {
    const version = await sharp(await grayPhoto(400, 400))
      .raw()
      .toBuffer({ resolveWithObject: true });
    const output = await (
      await applyWatermark(version, [
        layer({ image: await redSquare(), mode: "estirar", opacityPct: 50 }),
      ])
    )
      .png()
      .toBuffer();

    // Mitad rojo, mitad gris: ~ (255+128)/2, (0+128)/2.
    const p = await pixel(output, 200, 200);
    expect(p.r).toBeGreaterThan(180);
    expect(p.r).toBeLessThan(205);
    expect(p.g).toBeGreaterThan(55);
    expect(p.g).toBeLessThan(75);
  });

  test("lo transparente de la capa no tapa la foto", async () => {
    // Un PNG transparente salvo un punto rojo en el medio.
    const side = 100;
    const pixels = Buffer.alloc(side * side * 4);
    const middle = (50 * side + 50) * 4;
    pixels.set([255, 0, 0, 255], middle);
    const withHole = await sharp(pixels, {
      raw: { width: side, height: side, channels: 4 },
    })
      .png()
      .toBuffer();

    const version = await sharp(await grayPhoto(400, 400))
      .raw()
      .toBuffer({ resolveWithObject: true });
    const output = await (
      await applyWatermark(version, [
        layer({ image: withHole, mode: "estirar" }),
      ])
    )
      .png()
      .toBuffer();

    expect(isGray(await pixel(output, 10, 10))).toBe(true);
    expect(isGray(await pixel(output, 390, 390))).toBe(true);
  });

  test("el mosaico se repite por toda la foto", async () => {
    const version = await sharp(await grayPhoto(1000, 1000))
      .raw()
      .toBuffer({ resolveWithObject: true });
    const output = await (
      await applyWatermark(version, [
        layer({ image: await redSquare(), mode: "mosaico", sizePct: 10 }),
      ])
    )
      .png()
      .toBuffer();

    // Un cuadrado opaco repetido sin hueco tapa todo, también la esquina
    // opuesta a donde arranca.
    expect(isRed(await pixel(output, 5, 5))).toBe(true);
    expect(isRed(await pixel(output, 995, 995))).toBe(true);
    expect(isRed(await pixel(output, 450, 730))).toBe(true);
  });

  test("cubrir tapa una foto de otra proporción sin dejar bordes", async () => {
    const version = await sharp(await grayPhoto(300, 900))
      .raw()
      .toBuffer({ resolveWithObject: true });
    const output = await (
      await applyWatermark(version, [
        layer({ image: await redSquare(), mode: "cubrir" }),
      ])
    )
      .png()
      .toBuffer();

    expect(isRed(await pixel(output, 1, 1))).toBe(true);
    expect(isRed(await pixel(output, 298, 898))).toBe(true);
  });

  test("las capas se apilan en orden: la última queda arriba", async () => {
    const blue = await sharp({
      create: {
        width: 10,
        height: 10,
        channels: 4,
        background: { r: 0, g: 0, b: 255, alpha: 1 },
      },
    })
      .png()
      .toBuffer();
    const version = await sharp(await grayPhoto(200, 200))
      .raw()
      .toBuffer({ resolveWithObject: true });
    const output = await (
      await applyWatermark(version, [
        layer({ image: await redSquare(), mode: "estirar" }),
        layer({ image: blue, mode: "estirar" }),
      ])
    )
      .png()
      .toBuffer();

    const p = await pixel(output, 100, 100);
    expect(p.b).toBeGreaterThan(200);
    expect(p.r).toBeLessThan(60);
  });
});

describe("en qué versiones de una foto de producto", () => {
  test("tarjeta y detalle llevan la marca; miniatura y vista previa no", async () => {
    const p = await processImage(await grayPhoto(1600, 1200), undefined, [
      layer({ image: await redSquare(), mode: "estirar" }),
    ]);
    const bySuffix = new Map(p.versions.map((v) => [v.suffix, v.body]));

    expect(isRed(await pixel(bySuffix.get("card")!, 300, 200))).toBe(true);
    expect(isRed(await pixel(bySuffix.get("detail")!, 700, 500))).toBe(true);
    expect(isGray(await pixel(bySuffix.get("thumb")!, 100, 75))).toBe(true);
    // La de Open Graph va sobre burdeos: el centro es la foto, gris.
    expect(isGray(await pixel(bySuffix.get("og")!, 600, 315))).toBe(true);
  });

  test("sin capas, la foto sale como siempre", async () => {
    const p = await processImage(await grayPhoto(1600, 1200));
    for (const v of p.versions.filter((v) => v.suffix !== "og")) {
      expect(isGray(await pixel(v.body, 10, 10))).toBe(true);
    }
  });

  test("las medidas guardadas no cambian por la marca", async () => {
    const withoutWatermark = await processImage(await grayPhoto(1600, 1200));
    const withWatermark = await processImage(
      await grayPhoto(1600, 1200),
      undefined,
      [layer({ image: await redSquare(), mode: "mosaico" })],
    );
    expect({
      width: withWatermark.width,
      height: withWatermark.height,
    }).toEqual({
      width: withoutWatermark.width,
      height: withoutWatermark.height,
    });
  });
});
