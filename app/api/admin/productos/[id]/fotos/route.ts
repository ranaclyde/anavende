import * as Sentry from "@sentry/nextjs";
import { NextResponse, type NextRequest } from "next/server";

import { consume } from "@/lib/rate-limit";
import { getSession } from "@/lib/session";
import { readProductPhotos, photosZip } from "@/modules/media/download";

/**
 * Las fotos de un producto en un zip. Se pide con `fetch` y no con un enlace:
 * así un error se muestra en vez de bajarse un archivo con un JSON adentro.
 */
export const runtime = "nodejs";

/** Cada zip lee y convierte todas las fotos: no es para pedirlo en ráfaga. */
const DOWNLOADS = { max: 10, windowMs: 60_000 };

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function error(message: string, status: number) {
  return NextResponse.json({ ok: false, message }, { status });
}

export async function GET(
  _request: NextRequest,
  ctx: RouteContext<"/api/admin/productos/[id]/fotos">,
) {
  const session = await getSession();
  // 404 y no 403, como la subida (§13.3).
  if (session?.role !== "admin" || session.profile.isBanned) {
    return error("No encontramos el producto.", 404);
  }

  const limit = consume(`fotos-zip:${session.profile.id}`, DOWNLOADS);
  if (!limit.allowed) {
    return error(
      `Demasiadas descargas seguidas. Esperá ${limit.retryAfterSeconds} segundos.`,
      429,
    );
  }

  const { id } = await ctx.params;
  if (!UUID_PATTERN.test(id)) return error("No encontramos el producto.", 404);

  try {
    const product = await readProductPhotos(id);
    if (!product) return error("No encontramos el producto.", 404);

    const zip = await photosZip(product);
    if (!zip) return error("Este producto todavía no tiene fotos.", 404);

    const fileName = `${product.slug}-fotos.zip`;
    return new Response(new Uint8Array(zip), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Length": String(zip.length),
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    Sentry.captureException(e);
    return error("No pudimos armar el zip. Probá de nuevo en un rato.", 500);
  }
}
