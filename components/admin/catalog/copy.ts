import type { ItemType } from "@/modules/catalog/schemas";

/**
 * Las palabras de cada listado, en un solo lugar — DR §10: así marcas,
 * categorías y colores no terminan con géneros distintos. Los mensajes de
 * error no están acá: los redacta el servidor (`lib/errors.ts`).
 */
export type ItemWords = {
  singular: string;
  plural: string;
  newLabel: string;
  empty: string;
  /** Qué se pierde de vista al desactivarlo. */
  deactivate: string;
  /** Concordancia: «Color» es masculino y las otras dos, femeninas. */
  active: string;
  inactive: string;
  demonstrative: string;
  /** Objeto directo: «borrar**la**» / «borrar**lo**». */
  pronoun: string;
  /** Artículo: «**la** marca», «**el** color». */
  article: string;
  /** «Al crear**la**, queda **elegida**». */
  selected: string;
};

export const WORDS: Record<ItemType, ItemWords> = {
  marca: {
    singular: "marca",
    plural: "marcas",
    newLabel: "Nueva marca",
    empty: "Todavía no cargaste ninguna marca.",
    deactivate:
      "Va a dejar de ofrecerse al cargar productos y de aparecer en los filtros de la tienda.",
    active: "Activa",
    inactive: "Inactiva",
    demonstrative: "esta",
    pronoun: "la",
    article: "la",
    selected: "elegida",
  },
  categoria: {
    singular: "categoría",
    plural: "categorías",
    newLabel: "Nueva categoría",
    empty: "Todavía no cargaste ninguna categoría.",
    deactivate:
      "Va a dejar de ofrecerse al cargar productos y de aparecer en el menú de la tienda.",
    active: "Activa",
    inactive: "Inactiva",
    demonstrative: "esta",
    pronoun: "la",
    article: "la",
    selected: "elegida",
  },
  color: {
    singular: "color",
    plural: "colores",
    newLabel: "Nuevo color",
    empty: "Todavía no cargaste ningún color.",
    deactivate: "Va a dejar de ofrecerse al agregarle colores a un producto.",
    active: "Activo",
    inactive: "Inactivo",
    demonstrative: "este",
    pronoun: "lo",
    article: "el",
    selected: "elegido",
  },
};

export const CATEGORY_TEXT = {
  label: "Texto de la página (opcional)",
  hint: (max: number) =>
    `Dos o tres renglones sobre qué hay en esta categoría. Se ve debajo del título y en Google. Sin texto, va la frase general de la tienda. Hasta ${max} caracteres.`,
} as const;

/** Solo las categorías se destacan, por eso no entra en `PALABRAS`. */
export const FEATURED = {
  label: "Destacada",
  hint: "Aparece primero en el menú de la tienda, en la portada y en los filtros. Si destacás todas, ninguna se adelanta.",
  feature: "Destacar",
  remove: "Quitar de destacadas",
} as const;

/** El logo de una marca o de un medio de pago: el trámite es el mismo. */
export const LOGO = {
  label: "Logo",
  optional: "(opcional)",
  choose: "Elegir archivo",
  change: "Cambiar",
  remove: "Quitar",
  hint: "JPG, PNG o WEBP, hasta 10 MB. Se guarda optimizado.",
  noLogo: "Sin logo",
  uploading: "Subiendo el logo",
  /**
   * Cuando la fila se creó pero su logo no pudo subirse. El sujeto y el verbo
   * los pone quien llama, para que concuerden en género.
   */
  failedAfterCreate: (subject: string, edit: string) =>
    `${subject} se creó, pero el logo no se pudo subir. ${edit} para intentar de nuevo.`,
} as const;

/** La imagen de categoría: usa el selector del logo y sus botones. */
export const CATEGORY_IMAGE = {
  label: "Imagen",
  noLogo: "Sin imagen",
  uploading: "Subiendo la imagen",
  failedAfterCreate:
    "La categoría se creó, pero la imagen no se pudo subir. Editala para intentar de nuevo.",
} as const;

/**
 * Las categorías relacionadas — RF-31. Los avisos sobre la otra categoría
 * nombran a las dos: «Pads deja de recomendar Teclados».
 */
export const RELATED = {
  label: "Categorías relacionadas",
  hint: "En las fichas de esta categoría se recomiendan productos de estas, en este orden. Una recíproca recomienda también en el otro sentido.",
  choose: "Elegir categorías",
  noOthers: "Todavía no hay otras categorías activas para relacionar.",
  inactive: "Inactiva",
  adds: (n: number) =>
    n === 0
      ? "No aporta productos activos"
      : n === 1
        ? "1 producto activo"
        : `${n} productos activos`,
  /** La versión corta, para el renglón del paso de elegir. */
  products: (n: number) =>
    n === 0 ? "Sin productos" : n === 1 ? "1 producto" : `${n} productos`,
  reciprocalShort: "Recíproca",
  reciprocal: (other: string, thisOne: string) =>
    `Recíproca: ${other} también recomienda ${thisOne}`,
  stopsRecommending: (other: string, thisOne: string) =>
    `Al guardar, ${other} deja de recomendar ${thisOne}.`,
  removedOnOtherSide: (others: string[], thisOne: string) =>
    others.length === 1
      ? `Al guardar, ${others[0]} también deja de recomendar ${thisOne}.`
      : `Al guardar, ${others.slice(0, -1).join(", ")} y ${others.at(-1)} también dejan de recomendar ${thisOne}.`,
  // El paso de elegir.
  selectionTitle: "Elegir categorías relacionadas",
  selectionSubtitle: (thisOne: string) =>
    `Marcá las que complementan a ${thisOne}. Las nuevas se suman al final y las ordenás después.`,
  search: "Buscar una categoría",
  noMatches: (t: string) =>
    `Ninguna categoría activa coincide con «${t}». Probá con menos letras.`,
  done: (n: number) => (n === 0 ? "Listo" : `Listo (${n})`),
} as const;
