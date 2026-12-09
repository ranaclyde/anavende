import type { BrowserContext, Page } from "@playwright/test";

import { THEME_COOKIE } from "@/lib/admin-theme";

import type { Account } from "../support/test-data";

/**
 * Entra por `/ingresar` con la sesión real de la aplicación. Espera solo a
 * salir de esa pantalla: la administradora y la compradora caen en lugares
 * distintos.
 */
export async function signIn(page: Page, account: Account): Promise<void> {
  await page.goto("/ingresar");
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Contraseña").fill(account.password);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/ingresar"));
}

/** El panel en modo oscuro, como lo deja el interruptor (`lib/admin-theme.ts`). */
export async function darkPanel(context: BrowserContext): Promise<void> {
  await context.addCookies([
    { name: THEME_COOKIE, value: "dark", domain: "localhost", path: "/admin" },
  ]);
}
