import { createClient } from "@supabase/supabase-js";

import { expect, test, type Page } from "./support/test";

import { suffix } from "./support/test-data";
import {
  TURNSTILE_KEYS,
  turnstileShown,
  forceTurnstileKey,
} from "./support/turnstile";

/**
 * Sin Turnstile no hay alta, ni ingreso, ni recuperación, ni reenvío (TS
 * §16). El captcha lo hace cumplir GoTrue (`[auth.captcha]` en
 * `supabase/config.toml`), no la pantalla: por eso el primer test le pega a
 * GoTrue directo, como un programa que se saltea la tienda.
 */

const TURNSTILE_SCRIPT =
  /^https:\/\/challenges\.cloudflare\.com\/turnstile\/v0\/api\.js/;

const gotrue = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } },
).auth;

test("GoTrue rechaza las cuatro sin token", async () => {
  const email = `e2e-captcha-${suffix()}@ejemplo.test`;

  const signUp = await gotrue.signUp({ email, password: `Prueba-${suffix()}` });
  const signIn = await gotrue.signInWithPassword({ email, password: "x" });
  const passwordReset = await gotrue.resetPasswordForEmail(email);
  const resend = await gotrue.signInWithOtp({
    email,
    options: { shouldCreateUser: false },
  });

  for (const [name, { error }] of Object.entries({
    signUp,
    signIn,
    passwordReset,
    resend,
  })) {
    expect(error?.code, name).toBe("captcha_failed");
  }
});

const SCREENS = [
  ["/ingresar", "Ingresar"],
  ["/registro", "Crear cuenta"],
  ["/recuperar", "Mandame el enlace"],
  ["/registro/verificar?email=alguien%40ejemplo.test", "No me llegó, reenviar"],
] as const;

async function fillSignIn(page: Page) {
  await page.getByLabel("Email").fill(`nadie-${suffix()}@ejemplo.test`);
  await page.getByLabel("Contraseña").fill("una contraseña cualquiera");
}

const WRONG_PASSWORD = "Ese email y esa contraseña no coinciden";

test("el captcha no se ve y el botón está habilitado desde el principio", async ({
  page,
}) => {
  for (const [route, button] of SCREENS) {
    // El iframe de Turnstile vive en un shadow DOM cerrado que Playwright no
    // ve: se mira que la pantalla cargue su script.
    const script = page.waitForRequest(TURNSTILE_SCRIPT);
    await page.goto(route);
    await script;

    await expect(
      page.getByRole("button", { name: button }),
      route,
    ).toBeEnabled();
    await expect(page.locator("[data-turnstile]"), route).toHaveAttribute(
      "data-turnstile",
      "oculto",
    );
  }
});

test("tocar el botón antes del token espera y envía solo", async ({ page }) => {
  // El script de Cloudflare queda retenido hasta después del toque: así el
  // token no puede haber llegado antes. Sin `load`, que lo esperaría.
  let release!: () => void;
  const held = new Promise<void>((go) => (release = go));
  const requested = page.waitForRequest(TURNSTILE_SCRIPT);
  await page.route(TURNSTILE_SCRIPT, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/ingresar", { waitUntil: "domcontentloaded" });
  // El script se pide después de hidratar: ya se puede usar el formulario.
  await requested;
  await fillSignIn(page);

  // Ocupado, el botón se llama «Ingresando»: se lo busca por su tipo.
  const button = page.locator("form button[type=submit]");
  await button.click();
  await expect(button).toHaveAttribute("aria-busy", "true");
  release();
  // Llegó a GoTrue con el token: contesta por la contraseña, no por el
  // captcha.
  await expect(page.getByText(WRONG_PASSWORD)).toBeVisible({ timeout: 15_000 });
});

test("si Cloudflare pide la casilla, aparece compacta y el envío la espera", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await forceTurnstileKey(page, TURNSTILE_KEYS.casilla);
  await page.goto("/ingresar");
  await turnstileShown(page);

  const captcha = page.locator("[data-turnstile]");
  await expect(captcha).toHaveAttribute("data-turnstile", "casilla");
  // Compacta: entra en la tarjeta sin salirse de costado.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - 320,
  );
  expect(overflow).toBe(0);

  await fillSignIn(page);
  // Ocupado, el botón se llama «Ingresando»: se lo busca por su tipo.
  const button = page.locator("form button[type=submit]");
  await button.click();
  await expect(button).toHaveAttribute("aria-busy", "true");

  // La casilla está en un iframe de otro origen: se toca por su lugar.
  const box = (await captcha.boundingBox())!;
  await page.mouse.click(box.x + 20, box.y + 30);
  await expect(page.getByText(WRONG_PASSWORD)).toBeVisible({ timeout: 15_000 });
});

test("si la verificación falla, lo dice, y enviar no hace nada", async ({
  page,
}) => {
  await forceTurnstileKey(page, TURNSTILE_KEYS.falla);
  await page.goto("/ingresar");

  const message = "No pudimos comprobar que sos una persona";
  await expect(page.getByText(message, { exact: false })).toBeVisible({
    timeout: 15_000,
  });

  await fillSignIn(page);
  const button = page.getByRole("button", { name: "Ingresar" });
  await expect(button).toHaveAccessibleDescription(new RegExp(message));
  await button.click();
  await expect(button).not.toHaveAttribute("aria-busy");
  await expect(page.getByText(WRONG_PASSWORD)).toHaveCount(0);
});

test("sin el script de Cloudflare se dice por qué, y enviar no hace nada", async ({
  page,
}) => {
  // Como con un bloqueador de anuncios.
  await page.route(TURNSTILE_SCRIPT, (route) => route.abort());
  await page.goto("/ingresar");

  const message = "No pudimos cargar la verificación";
  await expect(page.getByText(message, { exact: false })).toBeVisible();

  await fillSignIn(page);
  const button = page.getByRole("button", { name: "Ingresar" });
  await expect(button).toHaveAccessibleDescription(new RegExp(message));
  await button.click();
  await expect(button).not.toHaveAttribute("aria-busy");
  await expect(page.getByText(WRONG_PASSWORD)).toHaveCount(0);
});
