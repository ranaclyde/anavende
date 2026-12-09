import { expect, test } from "./support/test";

import { testData, type Account } from "./support/test-data";
import { darkPanel, signIn } from "./support/session";

/**
 * Modo oscuro del panel (DR §3.2): vive en una cookie que lee el servidor,
 * así que el panel llega oscuro en el HTML, sin `<script>` que corra antes
 * de pintar, y no se pega a la tienda.
 */

const db = testData();
let admin: Account;

test.beforeAll(async () => {
  admin = await db.createAccount("Ana", "admin");
});

test.afterAll(async () => {
  await db.teardown();
});

test("con la cookie, el panel llega oscuro en el HTML del servidor", async ({
  page,
}) => {
  await signIn(page, admin);
  await darkPanel(page.context());

  // El HTML tal cual sale del servidor, antes de que corra nada en el navegador.
  const html = await (await page.request.get("/admin")).text();
  expect(html).toMatch(/<div[^>]*data-scale="admin"[^>]*data-theme="dark"/);
  expect(html).not.toContain("anavende:admin-theme");
});

test("el interruptor se recuerda, no se pega a la tienda y no ensucia la consola", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const messages: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") {
      messages.push(message.text());
    }
  });

  await signIn(page, admin);
  await page.goto("/admin");
  const frame = page.locator('[data-scale="admin"]').first();
  const menu = page.getByRole("complementary", {
    name: "Secciones del panel",
  });
  await expect(frame).not.toHaveAttribute("data-theme");

  await menu.getByRole("button", { name: "Modo claro" }).click();
  await expect(frame).toHaveAttribute("data-theme", "dark");
  await expect(
    menu.getByRole("button", { name: "Modo oscuro" }),
  ).toHaveAttribute("aria-pressed", "true");

  await page.reload();
  await expect(frame).toHaveAttribute("data-theme", "dark");

  // Navegación del cliente: no hay recarga que limpie nada.
  await menu.getByRole("link", { name: "Ver la tienda" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.locator("[data-theme]")).toHaveCount(0);
  expect(
    await page.evaluate(
      () => getComputedStyle(document.documentElement).colorScheme,
    ),
  ).toBe("light");

  // «Atrás» reusa el layout guardado: el modo tiene que seguir siendo oscuro.
  await page.goBack();
  await expect(frame).toHaveAttribute("data-theme", "dark");

  // Y de vuelta a claro, también recordado.
  await menu.getByRole("button", { name: "Modo oscuro" }).click();
  await page.reload();
  await expect(frame).not.toHaveAttribute("data-theme");

  expect(messages.filter((text) => /script/i.test(text))).toEqual([]);
});
