import "server-only";

import { asc, eq, inArray, sql } from "drizzle-orm";
import sharp from "sharp";

import { db } from "@/db";
import {
  watermarkImages,
  watermarkLayers,
  watermarkSettings,
} from "@/db/schema/settings";
import { domainError } from "@/lib/errors";
import { getStorage } from "@/lib/storage";
import type { Capa, CapaLista } from "@/modules/media/marca-de-agua";
import { MAXIMO_DE_CAPAS } from "@/modules/media/marca-de-agua";
import { clave } from "@/modules/media/tamanos";
import { validarArchivo } from "@/modules/media/validar";

// La composición vive en `modules/media/marca-de-agua.ts`; esto guarda, lee y
// entrega las capas (TECHNICAL-SPEC §9.6).

export const WATERMARK_SUFFIX = "marca";

const MAX_WIDTH = 2000;

export function watermarkKey(imageId: string): string {
  return `marcas-de-agua/${imageId}`;
}

export function watermarkFile(base: string): string {
  return clave(base, WATERMARK_SUFFIX);
}

/**
 * Se puede recordar sin invalidar: la clave lleva un UUID por imagen y una
 * imagen de la biblioteca no se reemplaza nunca.
 */
const cachedBytes = new Map<string, Buffer>();
const MAX_CACHED = 8;

async function bytesOf(storageKey: string): Promise<Buffer> {
  const cached = cachedBytes.get(storageKey);
  if (cached) return cached;

  const bytes = await getStorage().get(watermarkFile(storageKey));
  if (cachedBytes.size >= MAX_CACHED) {
    cachedBytes.delete(cachedBytes.keys().next().value!);
  }
  cachedBytes.set(storageKey, bytes);
  return bytes;
}

/** Sin fila, la marca está apagada (§5.9). */
export async function isEnabled(): Promise<boolean> {
  const [row] = await db
    .select({ enabled: watermarkSettings.enabled })
    .from(watermarkSettings)
    .where(eq(watermarkSettings.id, 1));
  return row?.enabled ?? false;
}

async function writeEnabled(enabled: boolean): Promise<void> {
  await db.execute(sql`
    INSERT INTO watermark_settings (id, enabled, updated_at)
    VALUES (1, ${enabled}, now())
    ON CONFLICT (id) DO UPDATE
      SET enabled = EXCLUDED.enabled, updated_at = now()`);
}

/** Prender sin capas no se puede: diría «activada» y las fotos saldrían limpias. */
export async function switchWatermark(enabled: boolean): Promise<boolean> {
  if (enabled) {
    const [{ n }] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(watermarkLayers);
    if (n === 0) {
      throw domainError("VALIDATION", {
        message: "Armá al menos una capa antes de activar la marca de agua.",
      });
    }
  }
  await writeEnabled(enabled);
  return enabled;
}

export type WatermarkImage = {
  id: string;
  storageKey: string;
  name: string;
  width: number;
  height: number;
};

/** Solo PNG o WEBP: un JPG no tiene transparencia y taparía la foto. */
export async function uploadWatermarkImage(
  file: Buffer,
  name: string,
): Promise<WatermarkImage> {
  const mimeType = validarArchivo(file);
  if (mimeType === "image/jpeg") {
    throw domainError("VALIDATION", {
      message:
        "La marca de agua necesita fondo transparente, y un JPG no lo tiene. Subila en PNG.",
    });
  }

  let result;
  try {
    result = await sharp(file)
      .resize({ width: MAX_WIDTH, withoutEnlargement: true })
      .webp({ lossless: true })
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw domainError("VALIDATION", {
      message: "No pudimos leer esa imagen. Puede estar dañada.",
    });
  }

  const id = crypto.randomUUID();
  const base = watermarkKey(id);
  const store = getStorage();
  await store.put(watermarkFile(base), result.data, "image/webp");

  try {
    const [row] = await db
      .insert(watermarkImages)
      .values({
        id,
        storageKey: base,
        name:
          name
            .replace(/\.[a-z0-9]+$/i, "")
            .trim()
            .slice(0, 80) || "Marca de agua",
        width: result.info.width,
        height: result.info.height,
      })
      .returning();
    return row;
  } catch (e) {
    await store.delete(watermarkFile(base)).catch(() => {});
    throw e;
  }
}

/**
 * Se lleva sus capas (`ON DELETE CASCADE`); si no queda ninguna, la marca se
 * apaga. Devuelve si se apagó.
 */
export async function deleteWatermarkImage(
  id: string,
): Promise<{ turnedOff: boolean }> {
  const result = await db.transaction(async (tx) => {
    const [row] = await tx
      .delete(watermarkImages)
      .where(eq(watermarkImages.id, id))
      .returning({ storageKey: watermarkImages.storageKey });
    if (!row) throw domainError("NOT_FOUND");

    const [{ n }] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(watermarkLayers);
    let turnedOff = false;
    if (n === 0) {
      const switchedOff = await tx.execute(sql`
        UPDATE watermark_settings SET enabled = false, updated_at = now()
         WHERE id = 1 AND enabled`);
      turnedOff = (switchedOff as unknown as { count: number }).count > 0;
    }
    return { storageKey: row.storageKey, turnedOff };
  });

  // Después de la fila (§9.1): un archivo de más es basura; una fila sin
  // archivo es una capa rota.
  await getStorage()
    .delete(watermarkFile(result.storageKey))
    .catch(() => {});
  cachedBytes.delete(result.storageKey);

  return { turnedOff: result.turnedOff };
}

export type SavedLayer = Capa & { imageId: string };

/** Llega la lista completa y reemplaza todas las capas. Sin capas, la marca se apaga. */
export async function saveLayers(
  layers: readonly SavedLayer[],
): Promise<{ turnedOff: boolean }> {
  if (layers.length > MAXIMO_DE_CAPAS) {
    throw domainError("VALIDATION", {
      message: `Entran hasta ${MAXIMO_DE_CAPAS} capas.`,
    });
  }

  return db.transaction(async (tx) => {
    if (layers.length > 0) {
      const ids = [...new Set(layers.map((c) => c.imageId))];
      const [{ n }] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(watermarkImages)
        .where(inArray(watermarkImages.id, ids));
      if (n !== ids.length) {
        throw domainError("VALIDATION", {
          message:
            "Una de las imágenes ya no está en la biblioteca. Actualizá la página y probá de nuevo.",
        });
      }
    }

    await tx.delete(watermarkLayers);
    if (layers.length > 0) {
      await tx.insert(watermarkLayers).values(
        layers.map((c, i) => ({
          imageId: c.imageId,
          mode: c.mode,
          anchor: c.anchor,
          sizePct: c.sizePct,
          marginPct: c.marginPct,
          opacityPct: c.opacityPct,
          sortOrder: i,
        })),
      );
      return { turnedOff: false };
    }

    const switchedOff = await tx.execute(sql`
      UPDATE watermark_settings SET enabled = false, updated_at = now()
       WHERE id = 1 AND enabled`);
    return {
      turnedOff: (switchedOff as unknown as { count: number }).count > 0,
    };
  });
}

/** Recibe la lista y no la lee porque la vista previa manda capas sin guardar. */
export async function prepareLayers(
  layers: readonly SavedLayer[],
): Promise<CapaLista[]> {
  if (layers.length === 0) return [];

  const ids = [...new Set(layers.map((c) => c.imageId))];
  const images = await db
    .select({ id: watermarkImages.id, storageKey: watermarkImages.storageKey })
    .from(watermarkImages)
    .where(inArray(watermarkImages.id, ids));
  const keys = new Map(images.map((i) => [i.id, i.storageKey]));

  const ready: CapaLista[] = [];
  for (const c of layers) {
    const storageKey = keys.get(c.imageId);
    if (!storageKey) {
      throw domainError("VALIDATION", {
        message:
          "Una de las imágenes ya no está en la biblioteca. Actualizá la página y probá de nuevo.",
      });
    }
    ready.push({
      mode: c.mode,
      anchor: c.anchor,
      sizePct: c.sizePct,
      marginPct: c.marginPct,
      opacityPct: c.opacityPct,
      image: await bytesOf(storageKey),
    });
  }
  return ready;
}

export async function readLayers(): Promise<SavedLayer[]> {
  return db
    .select({
      imageId: watermarkLayers.imageId,
      mode: watermarkLayers.mode,
      anchor: watermarkLayers.anchor,
      sizePct: watermarkLayers.sizePct,
      marginPct: watermarkLayers.marginPct,
      opacityPct: watermarkLayers.opacityPct,
    })
    .from(watermarkLayers)
    .orderBy(asc(watermarkLayers.sortOrder));
}

/** Se lee en cada subida: un cambio surte efecto en la siguiente sin invalidar nada. */
export async function layersForUpload(): Promise<CapaLista[]> {
  if (!(await isEnabled())) return [];
  return prepareLayers(await readLayers());
}
