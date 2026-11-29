"use server";

import { refresh } from "next/cache";

import { action } from "@/lib/action";
import { add, changeQuantity, remove, clear } from "@/modules/cart/operations";
import { remember, take } from "@/modules/cart/pending";
import { cartLine, noInput, variantOnly } from "@/modules/cart/schemas";

// `refresh()` y no `revalidatePath`: nada del carrito está cacheado (lee la
// sesión), lo que hay que actualizar es la pantalla abierta.

export const addToCart = action
  .input(cartLine)
  .auth("customer")
  .handler(async ({ input, ctx }) => {
    const result = await add(ctx.session.profile.id, input);
    refresh();
    return result;
  });

export const changeCartQuantity = action
  .input(cartLine)
  .auth("customer")
  .handler(async ({ input, ctx }) => {
    const result = await changeQuantity(ctx.session.profile.id, input);
    refresh();
    return result;
  });

export const removeFromCart = action
  .input(variantOnly)
  .auth("customer")
  .handler(async ({ input, ctx }) => {
    const result = await remove(ctx.session.profile.id, input.variantId);
    refresh();
    return result;
  });

export const emptyCart = action
  .input(noInput)
  .auth("customer")
  .handler(async ({ ctx }) => {
    const result = await clear(ctx.session.profile.id);
    refresh();
    return result;
  });

/**
 * Es `public` porque quien la llama todavía no tiene sesión. No valida la
 * variante: el rechazo ocurre al retomar, con el stock de ese momento.
 */
export const rememberPendingPurchase = action
  .input(cartLine)
  .auth("public")
  .handler(async ({ input }) => {
    await remember(input);
    return { remembered: true };
  });

/**
 * La entrada no dice qué agregar, a propósito: sale de la cookie que escribió
 * el servidor. Si viniera del cliente, sería un «agregá esto» con otro nombre.
 */
export const resumePendingPurchase = action
  .input(noInput)
  .auth("customer")
  .handler(async ({ ctx }) => {
    const pending = await take();
    if (!pending) return { resumed: false as const };

    // Si esto tira, la cookie ya se borró: el intento no se repite.
    const { quantity } = await add(ctx.session.profile.id, pending);
    refresh();

    return { resumed: true as const, quantity };
  });
