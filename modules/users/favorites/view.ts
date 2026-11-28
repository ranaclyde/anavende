import "server-only";

import { cookies } from "next/headers";

import {
  favoritesViewSchema,
  type FavoritesView,
} from "@/modules/users/favorites/schemas";

// Cookie y no `localStorage`: la página es de servidor y, sin conocer la
// vista, la dibujaría como lista y saltaría a tarjetas al cargar.

export const FAVORITES_VIEW_COOKIE = "vista_favoritos";

const PATH = "/mi-cuenta/favoritos";
const ONE_YEAR = 60 * 60 * 24 * 365;

export function parseView(value: string | undefined): FavoritesView {
  const result = favoritesViewSchema.safeParse(value);
  return result.success ? result.data : "lista";
}

export async function readView(): Promise<FavoritesView> {
  const cookieStore = await cookies();
  return parseView(cookieStore.get(FAVORITES_VIEW_COOKIE)?.value);
}

export async function saveView(view: FavoritesView): Promise<void> {
  const cookieStore = await cookies();

  cookieStore.set(FAVORITES_VIEW_COOKIE, view, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: PATH,
    maxAge: ONE_YEAR,
  });
}
