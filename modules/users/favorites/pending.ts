import "server-only";

import { cookies } from "next/headers";
import { z } from "zod";

/**
 * El favorito que espera a que alguien inicie sesión (RF-05). Misma pieza que
 * `modules/cart/pending.ts`, con cookie propia: compartirla haría que
 * retomar una acción borre la otra.
 */

export const PENDING_FAVORITE_COOKIE = "favorito_pendiente";

const MAX_AGE_SECONDS = 60 * 60;

const productId = z.uuid();

export function parsePending(value: string | undefined): string | null {
  const result = productId.safeParse(value);
  return result.success ? result.data : null;
}

export async function remember(id: string): Promise<void> {
  const cookieStore = await cookies();

  cookieStore.set(PENDING_FAVORITE_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function hasPendingFavorite(): Promise<boolean> {
  const cookieStore = await cookies();
  return parsePending(cookieStore.get(PENDING_FAVORITE_COOKIE)?.value) !== null;
}

/** Leer y borrar en la misma pasada: se retoma una vez, salga bien o mal. */
export async function take(): Promise<string | null> {
  const cookieStore = await cookies();
  const id = parsePending(cookieStore.get(PENDING_FAVORITE_COOKIE)?.value);
  cookieStore.delete(PENDING_FAVORITE_COOKIE);
  return id;
}
