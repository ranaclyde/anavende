import { expect, test } from "./support/test";

import { axeFindings } from "./support/accessibility";

/**
 * El indicador de seguridad al elegir una contraseña (#267). Débil avisa
 * mientras se escribe y frena al enviar; el aviso se va al corregir (DR,
 * «Los errores aparecen al guardar y se van al corregir»). Nada se envía:
 * ninguna cuenta se crea.
 */

test("alta: una débil avisa, no se envía, y el error se va con una segura", async ({
  page,
}) => {
  await page.goto("/registro");
  const password = page.getByLabel("Contraseña");
  const status = page.getByRole("status").filter({ hasText: "Seguridad" });
  const weakError = page.getByText("Elegí una contraseña más segura.");

  await expect(page.getByText("Al menos 8 caracteres.")).toBeVisible();

  await password.fill("abc");
  await expect(page.getByText("Te faltan 5 caracteres.")).toBeVisible();

  await password.fill("perro123");
  await expect(status).toHaveText("Seguridad: Débil");
  await expect(
    page.getByText(
      "Es fácil de adivinar: sumá otra palabra o hacela más larga.",
    ),
  ).toBeVisible();
  // Mientras se escribe es un aviso, no un error.
  await expect(password).not.toHaveAttribute("aria-invalid", "true");
  await expect(weakError).toHaveCount(0);

  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(weakError).toBeVisible();
  await expect(password).toHaveAttribute("aria-invalid", "true");
  await expect(page).toHaveURL(/\/registro/);
  expect(await axeFindings(page, "form")).toEqual([]);

  await password.fill("perro-mate-27");
  await expect(status).toHaveText("Seguridad: Segura");
  await expect(weakError).toHaveCount(0);
  await expect(password).not.toHaveAttribute("aria-invalid", "true");

  await password.fill("mate con bizcochitos");
  await expect(status).toHaveText("Seguridad: Muy segura");
});

test("alta: el propio nombre no es una contraseña segura", async ({ page }) => {
  await page.goto("/registro");
  await page.getByLabel("Nombre").fill("Rosalinda");
  await page.getByLabel("Apellido").fill("Quiroga");
  await page.getByLabel("Contraseña").fill("rosalindaquiroga");

  await expect(
    page.getByRole("status").filter({ hasText: "Seguridad" }),
  ).toHaveText("Seguridad: Débil");
});

test("si se corrige el nombre, el aviso de débil se va sin tocar la contraseña", async ({
  page,
}) => {
  await page.goto("/registro");
  await page.getByLabel("Nombre").fill("Zorbelina");
  await page.getByLabel("Apellido").fill("Truqueta");
  const password = page.getByLabel("Contraseña");
  await password.fill("zorbelinatruqueta");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(password).toHaveAttribute("aria-invalid", "true");

  await page.getByLabel("Nombre").fill("Ana");
  await page.getByLabel("Apellido").fill("Pérez");

  await expect(
    page.getByRole("status").filter({ hasText: "Seguridad" }),
  ).not.toHaveText("Seguridad: Débil");
  await expect(password).not.toHaveAttribute("aria-invalid");
  await expect(page.getByText("Elegí una contraseña más segura.")).toBeHidden();
});
