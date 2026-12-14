import type { BrowserContext, Page } from "@playwright/test";

/**
 * Las claves de prueba de Cloudflare: una pasa sola, otra pide siempre la
 * casilla y otra falla siempre. La de `.env.local` es la que pasa.
 */
export const TURNSTILE_KEYS = {
  casilla: "3x00000000000000000000FF",
  falla: "2x00000000000000000000AB",
} as const;

/**
 * Cambia la clave de Turnstile en el JavaScript que recibe el navegador:
 * `NEXT_PUBLIC_TURNSTILE_SITE_KEY` queda escrita al compilar, y el servidor
 * de desarrollo es uno solo para todos los tests.
 */
export async function forceTurnstileKey(
  target: BrowserContext | Page,
  key: (typeof TURNSTILE_KEYS)[keyof typeof TURNSTILE_KEYS],
) {
  const current = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  if (!current) throw new Error("Falta NEXT_PUBLIC_TURNSTILE_SITE_KEY");
  await target.route(/\/_next\/static\/.*\.js/, async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replaceAll(current, key);
    await route.fulfill({ response, body });
  });
}

/** Espera a que cada captcha de la página muestre la casilla o el error. */
export async function turnstileShown(page: Page) {
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll<HTMLElement>("[data-turnstile]")].every(
        (e) => e.dataset.turnstile !== "oculto",
      ),
    undefined,
    { timeout: 15_000 },
  );
}
