import { sql } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { db } from "@/db";
import {
  switchWatermark,
  watermarkFile,
  deleteWatermarkImage,
  isEnabled,
  saveLayers,
  readLayers,
  layersForUpload,
  uploadWatermarkImage,
  type SavedLayer,
} from "@/modules/watermark/service";
import {
  deleteVariantImage,
  publishVariantImage,
} from "@/modules/media/upload";
import { fileKey } from "@/modules/media/sizes";
import { storage, exists, jpeg } from "@/tests/support/images";
import { cleanCatalog, createVariant } from "@/tests/support/catalog";
import { rejectsCall } from "@/tests/support/errors";

/**
 * Marca de agua contra la base y Storage de verdad (RF-39, TS §9.6). Es UNA
 * para toda la tienda: el test la deja como estaba, que en el stack local
 * puede haber una armada a mano.
 */

let before: { isActive: boolean; layers: SavedLayer[] };

beforeAll(async () => {
  before = { isActive: await isEnabled(), layers: await readLayers() };
  await saveLayers([]);
});

afterAll(async () => {
  await saveLayers(before.layers);
  if (before.isActive) await switchWatermark(true);
  await cleanCatalog();
});

/** Un PNG rojo opaco: fácil de encontrar en la foto. */
async function redPng(): Promise<Buffer> {
  return sharp({
    create: {
      width: 64,
      height: 64,
      channels: 4,
      background: { r: 255, g: 0, b: 0, alpha: 1 },
    },
  })
    .png()
    .toBuffer();
}

const coverAll = (imageId: string): SavedLayer => ({
  imageId,
  mode: "estirar",
  anchor: "centro",
  sizePct: 20,
  marginPct: 0,
  opacityPct: 100,
});

async function center(key: string): Promise<{ r: number; g: number }> {
  const r = await fetch(storage.publicUrl(key));
  const { data, info } = await sharp(Buffer.from(await r.arrayBuffer()))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const i =
    (Math.floor(info.height / 2) * info.width + Math.floor(info.width / 2)) *
    info.channels;
  return { r: data[i], g: data[i + 1] };
}

describe("la biblioteca", () => {
  test("un PNG se guarda una vez, en WEBP, y se puede borrar", async () => {
    const image = await uploadWatermarkImage(await redPng(), "logo-ana.png");
    expect(image.name).toBe("logo-ana");
    expect(await exists(watermarkFile(image.storageKey))).toBe(true);

    await deleteWatermarkImage(image.id);
    expect(await exists(watermarkFile(image.storageKey))).toBe(false);
  });

  test("un JPG se rechaza: no tiene transparencia", async () => {
    const photo = await jpeg(50, 50);
    await rejectsCall(() => uploadWatermarkImage(photo, "foto.jpg"), /PNG/);
  });
});

describe("el interruptor", () => {
  test("no se puede activar sin capas", async () => {
    const reason = await switchWatermark(true).then(
      () => "",
      (e: Error) => e.message,
    );
    expect(reason).toMatch(/al menos una capa/);
    expect(await isEnabled()).toBe(false);
  });

  test("borrar la imagen de la única capa apaga la marca y se lleva la capa", async () => {
    const image = await uploadWatermarkImage(await redPng(), "a.png");
    await saveLayers([coverAll(image.id)]);
    await switchWatermark(true);

    const { turnedOff } = await deleteWatermarkImage(image.id);

    expect(turnedOff).toBe(true);
    expect(await isEnabled()).toBe(false);
    expect(await readLayers()).toEqual([]);
  });

  test("desactivar no borra las capas ni las imágenes", async () => {
    const image = await uploadWatermarkImage(await redPng(), "b.png");
    await saveLayers([coverAll(image.id)]);
    await switchWatermark(true);
    await switchWatermark(false);

    expect(await readLayers()).toHaveLength(1);
    expect(await exists(watermarkFile(image.storageKey))).toBe(true);

    await deleteWatermarkImage(image.id);
  });
});

describe("la subida de una foto de producto", () => {
  let imageId = "";

  beforeAll(async () => {
    imageId = (await uploadWatermarkImage(await redPng(), "c.png")).id;
    await saveLayers([coverAll(imageId)]);
  });

  afterAll(async () => {
    await deleteWatermarkImage(imageId);
  });

  test("activa: la tarjeta y el detalle llevan la marca y la fila lo dice", async () => {
    await switchWatermark(true);
    const { productId, variantId } = await createVariant();

    const uploaded = await publishVariantImage({
      productId,
      variantId,
      file: await jpeg(800, 600),
    });

    try {
      const [row] = await db.execute<{ brand: boolean }>(sql`
        SELECT has_watermark AS brand FROM variant_images WHERE id = ${uploaded.id}`);
      expect(row.brand).toBe(true);

      for (const suffix of ["card", "detail"]) {
        const p = await center(fileKey(uploaded.storageKey, suffix));
        expect(p.r).toBeGreaterThan(200);
        expect(p.g).toBeLessThan(60);
      }
    } finally {
      await deleteVariantImage(uploaded.id);
    }
  });

  test("desactivada: la foto sale sin marca, con las capas guardadas", async () => {
    await switchWatermark(false);
    expect(await layersForUpload()).toEqual([]);

    const { productId, variantId } = await createVariant();
    const uploaded = await publishVariantImage({
      productId,
      variantId,
      file: await jpeg(800, 600),
    });

    try {
      const [row] = await db.execute<{ brand: boolean }>(sql`
        SELECT has_watermark AS brand FROM variant_images WHERE id = ${uploaded.id}`);
      expect(row.brand).toBe(false);
      expect(await readLayers()).toHaveLength(1);
    } finally {
      await deleteVariantImage(uploaded.id);
    }
  });
});
