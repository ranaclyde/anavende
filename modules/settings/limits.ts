// Aparte de `schemas.ts` para que el formulario los use sin arrastrar Zod al
// navegador.

/** Con 0 el aviso no se encendería nunca: «sin stock» ya cubre ese caso. */
export const MIN_THRESHOLD = 1;

export const MAX_THRESHOLD = 100;

export const THRESHOLD_HINT =
  `Escribí un número entero del ${MIN_THRESHOLD} al ${MAX_THRESHOLD}: ` +
  "es a partir de cuántas unidades querés el aviso.";

/**
 * Lo que no cumpla la forma no se manda (`Number.parseInt("3,5")` daría 3);
 * el 101 sí, para que el servidor conteste por qué no entra.
 */
export const INTEGER_PATTERN = /^\d{1,3}$/;
