import { z } from "zod";

// No es `server-only`: la ficha y el carrito usan el tope para no ofrecer un
// número que el servidor va a rechazar.

/** Tope por variante en el carrito, aunque haya más stock (TECHNICAL-SPEC §6.2). */
export const MAX_PER_ITEM = 99;

const variantId = z.uuid();
const quantity = z.number().int().min(1).max(MAX_PER_ITEM);

export const cartLine = z.object({ variantId, cantidad: quantity });
export const variantOnly = z.object({ variantId });
export const noInput = z.object({});
