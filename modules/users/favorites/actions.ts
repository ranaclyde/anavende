"use server";

import { refresh } from "next/cache";

import { action } from "@/lib/action";
import { unmark, mark } from "@/modules/users/favorites/operations";
import { remember, take } from "@/modules/users/favorites/pending";
import {
  favoriteToggleInput,
  viewChoiceInput,
  noInput,
  productIdInput,
} from "@/modules/users/favorites/schemas";
import { saveView } from "@/modules/users/favorites/view";

/**
 * Guardar y quitar no refrescan, a propósito: en «Favoritos» la tarjeta
 * desaparecería en el acto, y quien la quitó sin querer no podría volver a
 * guardarla.
 */

export const toggleFavorite = action
  .input(favoriteToggleInput)
  .auth("customer")
  .handler(async ({ input, ctx }) => {
    const userId = ctx.session.profile.id;
    if (input.marked) await mark(userId, input.productId);
    else await unmark(userId, input.productId);
    return { marked: input.marked };
  });

export const chooseFavoritesView = action
  .input(viewChoiceInput)
  .auth("customer")
  .evenWithPendingClosure()
  .handler(async ({ input }) => {
    await saveView(input.view);
    refresh();
    return { view: input.view };
  });

export const rememberPendingFavorite = action
  .input(productIdInput)
  .auth("public")
  .handler(async ({ input }) => {
    await remember(input.productId);
    return { remembered: true };
  });

/** La entrada no dice qué guardar: sale de la cookie del servidor. */
export const resumePendingFavorite = action
  .input(noInput)
  .auth("customer")
  .handler(async ({ ctx }) => {
    const productId = await take();
    if (!productId) return { resumed: false as const };

    await mark(ctx.session.profile.id, productId);
    refresh();
    return { resumed: true as const };
  });
