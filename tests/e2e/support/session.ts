import type { Page } from "@playwright/test";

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
