/**
 * El GoTrue local exige captcha con el secreto de prueba de Turnstile, que
 * aprueba siempre (`supabase/config.toml`): las pruebas sin pantalla mandan este.
 */
export const TEST_CAPTCHA = "XXXX.DUMMY.TOKEN.XXXX";
