import { createClient } from "@supabase/supabase-js";

import { expect, test } from "./support/test";

import { suffix } from "./support/test-data";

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

test("las pantallas cargan el widget y el botón se habilita con el token", async ({
  page,
}) => {
  for (const [route, button] of [
    ["/ingresar", "Ingresar"],
    ["/registro", "Crear cuenta"],
    ["/recuperar", "Mandame el enlace"],
  ] as const) {
    // El iframe de Turnstile vive en un shadow DOM cerrado que Playwright no
    // ve: se mira que la pantalla cargue su script.
    const script = page.waitForRequest(TURNSTILE_SCRIPT);
    await page.goto(route);
    await script;

    // Con la clave de prueba el token llega solo.
    await expect(page.getByRole("button", { name: button }), route).toBeEnabled(
      {
        timeout: 15_000,
      },
    );
  }

  const script = page.waitForRequest(TURNSTILE_SCRIPT);
  await page.goto("/registro/verificar?email=alguien%40ejemplo.test");
  await script;
  await expect(
    page.getByRole("button", { name: "No me llegó, reenviar" }),
  ).toBeEnabled({ timeout: 15_000 });
});

test("sin el script de Cloudflare el botón no se habilita, y se dice por qué", async ({
  page,
}) => {
  // Como con un bloqueador de anuncios.
  await page.route(TURNSTILE_SCRIPT, (route) => route.abort());
  await page.goto("/ingresar");

  const button = page.getByRole("button", { name: "Ingresar" });
  await expect(
    page.getByText("No pudimos cargar la verificación", { exact: false }),
  ).toBeVisible();
  await expect(button).toBeDisabled();
  await expect(button).toHaveAccessibleDescription(
    /No pudimos cargar la verificación/,
  );
});
