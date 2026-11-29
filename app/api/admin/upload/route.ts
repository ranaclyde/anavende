import * as Sentry from "@sentry/nextjs";
import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { isDomainError } from "@/lib/errors";
import { consume } from "@/lib/rate-limit";
import { getSession } from "@/lib/session";
import { uploadWatermarkImage } from "@/modules/watermark/service";
import { publishVariantImage, publishLogo } from "@/modules/media/upload";
import { MAX_FILE_SIZE } from "@/modules/media/sizes";

/**
 * Route Handler y no Server Action: una acción pasaría el binario a base64
 * (§9.1). No pasa por el envoltorio de §6.2, así que sus controles —rol,
 * validación, traducción de errores, Sentry— se repiten acá a mano.
 *
 * Corre en Node, no en Edge: sharp es un binario nativo.
 */
export const runtime = "nodejs";

const UPLOADS = { max: 30, windowMs: 60_000 };

/**
 * Una sola ruta para toda imagen: una copia de los controles que se olvidara
 * de uno no fallaría, se abriría.
 */
const uploadInput = z.discriminatedUnion("destino", [
  z.object({
    destino: z.literal("variante"),
    productId: z.uuid(),
    variantId: z.uuid(),
    altText: z.string().trim().max(200).optional(),
  }),
  z.object({
    destino: z.literal("marca"),
    brandId: z.uuid(),
  }),
  z.object({
    destino: z.literal("medio-de-pago"),
    paymentMethodId: z.uuid(),
  }),
  z.object({
    destino: z.literal("categoria"),
    categoryId: z.uuid(),
  }),
  z.object({
    destino: z.literal("marca-de-agua"),
  }),
]);

export async function POST(request: NextRequest) {
  const session = await getSession();

  // 404 y no 403, y un texto que no confirma que la ruta exista (§13.3).
  if (session?.role !== "admin" || session.profile.isBanned) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "No pudimos subir la imagen. Actualizá la página y probá de nuevo.",
      },
      { status: 404 },
    );
  }

  // Antes de leer el cuerpo: una subida rechazada no llega a memoria.
  const limit = consume(`subida:${session.profile.id}`, UPLOADS);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        ok: false,
        message: `Subiste muchas imágenes seguidas. Esperá ${limit.retryAfterSeconds} segundos y probá de nuevo.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      },
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json(
      { ok: false, message: "No pudimos leer el archivo. Probá de nuevo." },
      { status: 400 },
    );
  }

  const parsed = uploadInput.safeParse({
    destino: form.get("destino"),
    productId: form.get("productId") ?? undefined,
    variantId: form.get("variantId") ?? undefined,
    brandId: form.get("brandId") ?? undefined,
    paymentMethodId: form.get("paymentMethodId") ?? undefined,
    categoryId: form.get("categoryId") ?? undefined,
    altText: form.get("altText") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "No pudimos subir la imagen. Actualizá la página y probá de nuevo.",
      },
      { status: 400 },
    );
  }

  const file = form.get("archivo");
  if (!(file instanceof File)) {
    return NextResponse.json(
      {
        ok: false,
        message: "No llegó ninguna imagen. Elegila de nuevo.",
      },
      { status: 400 },
    );
  }

  // Por tamaño ANTES de `arrayBuffer()`, que carga el archivo entero.
  if (file.size > MAX_FILE_SIZE) {
    const mb = (file.size / 1024 / 1024).toFixed(1);
    return NextResponse.json(
      {
        ok: false,
        message: `La imagen pesa ${mb} MB y el máximo son 10 MB. Probá con una más chica.`,
      },
      { status: 413 },
    );
  }

  try {
    const bytes = Buffer.from(await file.arrayBuffer());

    const data =
      parsed.data.destino === "marca-de-agua"
        ? await uploadWatermarkImage(bytes, file.name)
        : parsed.data.destino === "marca"
          ? await publishLogo({
              target: "marca",
              id: parsed.data.brandId,
              file: bytes,
            })
          : parsed.data.destino === "medio-de-pago"
            ? await publishLogo({
                target: "medio-de-pago",
                id: parsed.data.paymentMethodId,
                file: bytes,
              })
            : parsed.data.destino === "categoria"
              ? await publishLogo({
                  target: "categoria",
                  id: parsed.data.categoryId,
                  file: bytes,
                })
              : await publishVariantImage({
                  productId: parsed.data.productId,
                  variantId: parsed.data.variantId,
                  file: bytes,
                  altText: parsed.data.altText,
                });

    // Un `fetch` a un Route Handler no refresca al cliente como una Server
    // Action: la otra mitad es el `router.refresh()` de quien llama.
    revalidatePath(
      parsed.data.destino === "variante"
        ? "/admin/productos"
        : parsed.data.destino === "marca-de-agua"
          ? "/admin/configuracion"
          : "/admin/catalogo",
      "layout",
    );

    return NextResponse.json({ ok: true, data }, { status: 201 });
  } catch (e) {
    // Esperado, no un incidente: no va a Sentry (§6.3).
    if (isDomainError(e)) {
      return NextResponse.json(
        { ok: false, code: e.code, message: e.message },
        { status: e.code === "NOT_FOUND" ? 404 : 400 },
      );
    }

    Sentry.captureException(e);
    return NextResponse.json(
      {
        ok: false,
        message: "No pudimos guardar la imagen. Probá de nuevo en un momento.",
      },
      { status: 500 },
    );
  }
}
