import { expect, test } from "./support/test";

import { testData } from "./support/test-data";

/**
 * La vuelta después de ingresar no saca de la tienda (`lib/redirect-target.ts`).
 * Cualquiera puede mandar un enlace a `/ingresar` con el `volver` que quiera,
 * y `//otro.com` empieza con `/`.
 */

const db = testData();

test.afterAll(async () => {
  await db.teardown();
});

for (const returnTo of ["//example.com", "/\\example.com"]) {
  test(`ingresar con volver=${returnTo} se queda en la tienda`, async ({
    page,
    baseURL,
  }) => {
    const account = await db.createAccount("Volver");

    await page.goto(`/ingresar?volver=${encodeURIComponent(returnTo)}`);
    await page.getByLabel("Email").fill(account.email);
    await page.getByLabel("Contraseña").fill(account.password);
    await page.getByRole("button", { name: "Ingresar" }).click();
    await page.waitForURL((url) => !url.pathname.startsWith("/ingresar"));

    expect(new URL(page.url()).host).toBe(new URL(baseURL!).host);
  });
}
