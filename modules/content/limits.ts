// Aparte de `markdown.ts`, que es `server-only`: el editor también los usa.

/** Caracteres de TEXTO, no de Markdown. */
export const TEXT_LIMIT = 5000;

/** El contador aparece recién en los últimos 500 caracteres (DR §6.11). */
export const LIMIT_WARNING = 500;

export const LEGAL_TEXT_LIMIT = 15000;
