// La cookie de «Vistos recientemente» (TECHNICAL-SPEC §11.3). La leen el
// navegador y el servidor: este archivo no importa nada de servidor.

export const RECENTLY_VIEWED_COOKIE = "vistos";

export const MAX_RECENTLY_VIEWED = 10;

/** 90 días; una visita nueva la renueva. */
export const RECENTLY_VIEWED_MAX_AGE = 60 * 60 * 24 * 90;

/**
 * El separador es un punto: la coma no es válida en el valor de una cookie
 * (RFC 6265), y un UUID no lleva puntos.
 */
const SEPARATOR = ".";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * No confía en la cookie: cualquiera puede escribirle cualquier cosa. Se queda
 * con los UUID válidos, sin repetidos y hasta diez.
 */
export function readIds(value: string | undefined): string[] {
  if (!value) return [];
  const ids = value.split(SEPARATOR).filter((id) => UUID.test(id));
  return [...new Set(ids)].slice(0, MAX_RECENTLY_VIEWED);
}

/** Si `id` ya estaba, sube al primer lugar. */
export function addViewed(value: string | undefined, id: string): string {
  return [id, ...readIds(value).filter((x) => x !== id)]
    .slice(0, MAX_RECENTLY_VIEWED)
    .join(SEPARATOR);
}
