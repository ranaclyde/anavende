"use server";

import { cookies } from "next/headers";

import { action } from "@/lib/action";
import { RECENTLY_VIEWED_COOKIE } from "@/modules/catalog/products/recently-viewed-cookie";
import { noInput } from "@/modules/cart/schemas";

/**
 * Borrar la cookie desde una acción hace que Next vuelva a dibujar la página,
 * así que el bloque desaparece solo: ese es el aviso de que salió.
 */
export const clearRecentlyViewed = action
  .input(noInput)
  .auth("public")
  .handler(async () => {
    const cookieStore = await cookies();
    cookieStore.delete(RECENTLY_VIEWED_COOKIE);
    return { cleared: true };
  });
