import * as Sentry from "@sentry/nextjs";
import { and, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";

import { db } from "@/db";
import { variantImages } from "@/db/schema/catalog";
import { isDomainError } from "@/lib/errors";
import { consume } from "@/lib/rate-limit";
import { getSession } from "@/lib/session";
import { getStorage } from "@/lib/storage";
import { prepareLayers } from "@/modules/watermark/service";
import { layers as layersSchema } from "@/modules/watermark/schemas";
import { processImage } from "@/modules/media/process";
import { fileKey, MAX_FILE_SIZE, SIZES } from "@/modules/media/sizes";

/**
 * Vista previa de la marca de agua (§9.6) con las capas sin guardar, armada
 * por la misma `processImage` que la subida. La foto no se guarda. En vez
 * de la foto puede venir `muestra`, el id de una foto de producto sin marca.
 */
export const runtime = "nodejs";

/** Más holgado que la subida: arrastrar un deslizador dispara varias. */
const PREVIEWS = { max: 120, windowMs: 60_000 };

const DETAIL_SIZES = SIZES.filter((t) => t.suffix === "detail");

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function error(message: string, status: number) {
  return NextResponse.json({ ok: false, message }, { status });
}

/** Los bytes de la foto de muestra, o `null` si no es una sin marca. */
async function sampleBytes(id: string): Promise<Buffer | null> {
  if (!UUID_PATTERN.test(id)) return null;
  const [row] = await db
    .select({ storageKey: variantImages.storageKey })
    .from(variantImages)
    .where(and(eq(variantImages.id, id), eq(variantImages.hasWatermark, false)))
    .limit(1);
  if (!row) return null;
  return getStorage().get(fileKey(row.storageKey, "detail"));
}

export async function POST(request: NextRequest) {
  const session = await getSession();
  // 404 y no 403, como la subida (§13.3).
  if (session?.role !== "admin" || session.profile.isBanned) {
    return error("No pudimos armar la vista previa. Actualizá la página.", 404);
  }

  const limit = consume(`vista-marca:${session.profile.id}`, PREVIEWS);
  if (!limit.allowed) {
    return error(
      `Demasiadas vistas seguidas. Esperá ${limit.retryAfterSeconds} segundos.`,
      429,
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return error("No pudimos leer la foto. Elegila de nuevo.", 400);
  }

  const photo = form.get("foto");
  const sample = form.get("muestra");
  if (photo instanceof File && photo.size > MAX_FILE_SIZE) {
    return error("La foto pesa más de 10 MB. Probá con una más chica.", 413);
  }
  if (!(photo instanceof File) && typeof sample !== "string") {
    return error("Elegí una foto para probar.", 400);
  }

  let rawLayers: unknown;
  try {
    rawLayers = JSON.parse(String(form.get("capas") ?? "[]"));
  } catch {
    rawLayers = null;
  }
  const layers = layersSchema.safeParse(rawLayers);
  if (!layers.success) {
    return error("Alguna capa tiene un valor fuera de rango.", 400);
  }

  try {
    const original =
      photo instanceof File
        ? Buffer.from(await photo.arrayBuffer())
        : await sampleBytes(String(sample));
    if (!original) {
      return error("Esa foto ya no está. Elegí otra para probar.", 400);
    }
    const preparedLayers = await prepareLayers(layers.data);
    const { versions } = await processImage(
      original,
      DETAIL_SIZES,
      preparedLayers,
    );
    const [detail] = versions;

    return new NextResponse(new Uint8Array(detail.body), {
      status: 200,
      headers: {
        "Content-Type": "image/webp",
        // Es la foto de quien la está probando: que no la guarde nadie.
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    if (isDomainError(e)) return error(e.message, 400);
    Sentry.captureException(e);
    return error("No pudimos armar la vista previa. Probá de nuevo.", 500);
  }
}
