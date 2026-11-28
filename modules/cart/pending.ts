import "server-only";

import { cookies } from "next/headers";

import type { CartLine } from "@/modules/cart/operations";
import { cartLine } from "@/modules/cart/schemas";

/**
 * La compra que quedó esperando a que alguien inicie sesión (RF-08).
 *
 * Cookie y no un parámetro en la dirección: con la dirección, cualquier enlace
 * podría agregar algo al carrito de quien lo abra. Y no `sessionStorage`: el
 * enlace del email de verificación abre otra pestaña.
 *
 * `sameSite: "lax"` y no `strict`: el regreso desde el email viene de otro
 * sitio, y con `strict` la cookie no viajaría justo ahí.
 */

export const PENDING_CART_COOKIE = "carrito_pendiente";

const MAX_AGE_SECONDS = 60 * 60;

/**
 * Una cookie manipulada o de una versión anterior se ignora, no rompe la ficha.
 * Si la variante existe y hay stock lo decide la base, al agregar.
 */
export function parsePending(value: string | undefined): CartLine | null {
  if (!value) return null;

  let raw: unknown;
  try {
    raw = JSON.parse(value);
  } catch {
    return null;
  }

  const result = cartLine.safeParse(raw);
  return result.success ? result.data : null;
}

export async function remember(line: CartLine): Promise<void> {
  const cookieStore = await cookies();

  cookieStore.set(PENDING_CART_COOKIE, JSON.stringify(line), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

/** Solo lee: un Server Component no puede escribir cookies, borrarla es de la acción. */
export async function peek(): Promise<CartLine | null> {
  const cookieStore = await cookies();
  return parsePending(cookieStore.get(PENDING_CART_COOKIE)?.value);
}

/**
 * Se borra antes de intentar agregar, a propósito: si agregar falla (sin
 * stock), la cookie no debe reintentarlo en cada visita a la ficha.
 */
export async function take(): Promise<CartLine | null> {
  const cookieStore = await cookies();
  const line = parsePending(cookieStore.get(PENDING_CART_COOKIE)?.value);
  cookieStore.delete(PENDING_CART_COOKIE);
  return line;
}
