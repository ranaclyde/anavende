import { z } from "zod";

/**
 * Se dice si queda marcado, y no «alternar»: con doble clic o dos pestañas, un
 * «alternar» termina al revés de lo que la persona ve.
 */

const productId = z.uuid();

export const favoriteToggleInput = z.object({
  productId,
  marked: z.boolean(),
});

export const productIdInput = z.object({ productId });

export const noInput = z.object({});

export const favoritesViewSchema = z.enum(["lista", "tarjetas"]);
export type FavoritesView = z.infer<typeof favoritesViewSchema>;

export const viewChoiceInput = z.object({ view: favoritesViewSchema });
