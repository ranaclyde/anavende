// Sin `server-only` a propósito: el buscador filtra en el navegador y la
// página filtra igual en el servidor cuando se llega con `?q=`.

import { normalizeText } from "@/lib/text";

export type ShopCategory = {
  id: string;
  slug: string;
  name: string;
  /** Productos activos, con o sin stock: lo que muestra el catálogo (RN-05). */
  quantity: number;
  isFeatured: boolean;
  /** 200px, para la tarjeta en fila. */
  thumbnailUrl: string | null;
  /** 600px, para la cuadrada de «Destacadas». */
  imageUrl: string | null;
};

export function productCountText(quantity: number): string {
  return quantity === 1 ? "1 producto" : `${quantity} productos`;
}

export type SplitCategories = {
  /** Destacadas con productos. Vacía mientras se busca: estarían dos veces. */
  featured: ShopCategory[];
  /** Todas las que coinciden, destacadas incluidas. */
  withProducts: ShopCategory[];
  total: number;
  searching: boolean;
};

/**
 * Reparte las categorías en las dos secciones de DR §7.6, conservando el orden
 * de la base. `maxFeatured` es el de los chips de la home.
 */
export function splitCategories(
  categories: ShopCategory[],
  search: string,
  maxFeatured: number,
): SplitCategories {
  const query = normalizeText(search);
  const matching = query
    ? categories.filter((c) => normalizeText(c.name).includes(query))
    : categories;

  // La consulta ya trae solo las que tienen productos; el filtro queda por
  // si alguna llega en cero, que llevaría a un catálogo vacío.
  const withProducts = matching.filter((c) => c.quantity > 0);

  return {
    featured: query
      ? []
      : withProducts.filter((c) => c.isFeatured).slice(0, maxFeatured),
    withProducts,
    total: withProducts.length,
    searching: query !== "",
  };
}
