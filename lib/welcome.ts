/**
 * La deja la vuelta de Google al crear una cuenta, y la borra el navegador al
 * mostrar el toast de bienvenida: así sale una sola vez (§13.4). Sin
 * `httpOnly`, porque la lee el cliente.
 */
export const WELCOME_COOKIE = "bienvenida";

export const WELCOME_COOKIE_MAX_AGE_S = 600;
