import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { expect, test, type Browser, type Page } from "./support/test";

import { axeFindings } from "./support/accessibility";
import { testData, type Account, type Order } from "./support/test-data";
import { darkPanel, signIn } from "./support/session";
import {
  TURNSTILE_KEYS,
  turnstileShown,
  forceTurnstileKey,
} from "./support/turnstile";

/**
 * Todas las pantallas pasan axe (DESIGN-REFERENCE §9, FS RNF-02). Cada página
 * de `app/` se abre con los datos que la llenan, en el teléfono y en la
 * computadora; el panel, además, en oscuro, donde el contraste ya se rompió.
 *
 * **El primer test hace que esto no se olvide**: falla si una página de
 * `app/` no está en `SCREENS`. Una pantalla nueva entra al repaso o dice
 * por qué no.
 *
 * Lo que axe no ve (teclado, foco, zoom, color como único portador) está en
 * la lista de `DESIGN.md`.
 */

// Cada recorrido abre unas veinte pantallas y `next dev` compila cada una.
test.describe.configure({ timeout: 600_000 });
// Un botón que no aparece falla en segundos, no al final de los diez minutos.
test.use({ actionTimeout: 15_000 });

const db = testData();

let admin: Account;
let customer: Account;
let order: Order;
let product: { id: string; slug: string };
let category: string;
let address: string;

type Who = "visitante" | "compradora" | "admin";

type Screen = {
  /** La ruta como sale del archivo: `/productos/[slug]`. */
  route: string;
  who: Who;
  /** La dirección concreta, si la ruta tiene partes variables. */
  url?: () => string;
};

/**
 * Todas las páginas de `app/`. Una que no se pueda abrir va en
 * `UNCHECKED`, con el motivo.
 */
const SCREENS: Screen[] = [
  { route: "/", who: "visitante" },
  { route: "/productos", who: "visitante" },
  { route: "/categorias", who: "visitante" },
  {
    route: "/categorias/[slug]",
    who: "visitante",
    url: () => `/categorias/${category}`,
  },
  {
    route: "/productos/[slug]",
    who: "visitante",
    url: () => `/productos/${product.slug}`,
  },
  {
    route: "/legales/[slug]",
    who: "visitante",
    url: () => "/legales/garantias",
  },
  { route: "/contacto", who: "visitante" },
  { route: "/nosotros", who: "visitante" },
  { route: "/ingresar", who: "visitante" },
  { route: "/registro", who: "visitante" },
  {
    route: "/registro/verificar",
    who: "visitante",
    url: () => "/registro/verificar?email=alguien%40ejemplo.test",
  },
  { route: "/recuperar", who: "visitante" },
  { route: "/recuperar/nueva-contrasena", who: "visitante" },
  { route: "/error", who: "visitante" },

  { route: "/carrito", who: "compradora" },
  { route: "/checkout", who: "compradora" },
  { route: "/mi-cuenta", who: "compradora" },
  { route: "/mi-cuenta/baja", who: "compradora" },
  { route: "/mi-cuenta/compras", who: "compradora" },
  {
    route: "/mi-cuenta/compras/[numero]",
    who: "compradora",
    url: () => `/mi-cuenta/compras/${order.orderNumber}`,
  },
  { route: "/mi-cuenta/direcciones", who: "compradora" },
  { route: "/mi-cuenta/direcciones/nueva", who: "compradora" },
  {
    route: "/mi-cuenta/direcciones/[id]",
    who: "compradora",
    url: () => `/mi-cuenta/direcciones/${address}`,
  },
  { route: "/mi-cuenta/favoritos", who: "compradora" },
  {
    route: "/orden/[numero]",
    who: "compradora",
    url: () => `/orden/${order.orderNumber}`,
  },

  { route: "/admin", who: "admin" },
  { route: "/admin/catalogo/categorias", who: "admin" },
  { route: "/admin/catalogo/colores", who: "admin" },
  { route: "/admin/catalogo/marcas", who: "admin" },
  { route: "/admin/catalogo/medios-de-pago", who: "admin" },
  { route: "/admin/configuracion", who: "admin" },
  { route: "/admin/configuracion/marca-de-agua", who: "admin" },
  { route: "/admin/devoluciones", who: "admin" },
  {
    route: "/admin/legales/[slug]",
    who: "admin",
    url: () => "/admin/legales/garantias",
  },
  { route: "/admin/ordenes", who: "admin" },
  {
    route: "/admin/ordenes/[numero]",
    who: "admin",
    url: () => `/admin/ordenes/${order.orderNumber}`,
  },
  { route: "/admin/ordenes/nueva", who: "admin" },
  { route: "/admin/productos", who: "admin" },
  {
    route: "/admin/productos/[id]",
    who: "admin",
    url: () => `/admin/productos/${product.id}`,
  },
  { route: "/admin/productos/nuevo", who: "admin" },
  { route: "/admin/reportes", who: "admin" },
  { route: "/admin/usuarios", who: "admin" },
  {
    route: "/admin/usuarios/[id]",
    who: "admin",
    url: () => `/admin/usuarios/${customer.id}`,
  },
  { route: "/admin/usuarios/nuevo", who: "admin" },
];

const UNCHECKED: Record<string, string> = {
  "/admin/catalogo": "solo redirige a /admin/catalogo/marcas",
  "/admin/legales": "solo redirige a la primera página legal",
  "/mantenimiento":
    "con la tienda abierta manda al inicio, y cerrarla corta los demás tests",
};

/** Las que ya se salen de costado en el teléfono, con su issue. */
const KNOWN_OVERFLOW: Record<string, string> = {
  "/admin/ordenes": "#281",
  "/admin/usuarios": "#281",
};

/** `app/(shop)/productos/[slug]/page.tsx` → `/productos/[slug]`. */
function appRoutes(folder = join(process.cwd(), "app")): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((e) => {
    const route = join(folder, e.name);
    if (e.isDirectory()) return appRoutes(route);
    if (e.name !== "page.tsx") return [];
    const parts = relative(join(process.cwd(), "app"), folder)
      .split(sep)
      .filter((p) => p && !/^\(.*\)$/.test(p));
    return [`/${parts.join("/")}`];
  });
}

test.beforeAll(async () => {
  const word = Math.random().toString(36).slice(2, 8);
  const brand = `Teclas ${word}`;
  const brandId = await db.createBrand(brand);
  const categoryId = await db.createCategory(`Teclados ${word}`);
  const black = await db.createColor(`Negro ${word}`, "#111111");
  const white = await db.createColor(`Blanco ${word}`, "#FFFFFF");
  const keyboard = await db.createProduct({
    name: `Teclado ${word}`,
    brand,
    brandId,
    categoryId,
    price: "24500.00",
    colors: [black, white],
    stock: 5,
  });
  product = keyboard;
  category = await db.readCategorySlug(categoryId);

  // La hilera de la portada solo aparece con un medio de pago con logo.
  await db.createPaymentMethodWithLogo(`Tarjeta ${word}`);

  admin = await db.createAccount("Ana", "admin");
  customer = await db.createAccount("Compradora");
  order = await db.createOrder(customer, [
    {
      variant: keyboard.variants[0],
      product: keyboard,
      quantity: 1,
      price: "24500.00",
    },
  ]);

  const [row] = await db.sql<{ id: string }[]>`
    INSERT INTO addresses
      (user_id, label, recipient_name, phone, street, number,
       city, province, postal_code, is_default)
    VALUES
      (${customer.id}, 'Casa', 'Compradora De Prueba', '+5492920555555',
       'Av. Siempreviva', '742', 'Viedma', 'Río Negro', '8500', true)
    RETURNING id`;
  address = row.id;

  const [cart] = await db.sql<{ id: string }[]>`
    INSERT INTO carts (user_id) VALUES (${customer.id}) RETURNING id`;
  await db.sql`
    INSERT INTO cart_items (cart_id, variant_id, quantity, last_seen_price)
    VALUES (${cart.id}, ${keyboard.variants[1].id}, 1, '24500.00')`;
  await db.sql`
    INSERT INTO favorites (user_id, product_id)
    VALUES (${customer.id}, ${keyboard.id})`;
});

test.afterAll(async () => {
  await db.teardown();
});

test("todas las páginas de app/ están en el repaso", () => {
  const listed = new Set([
    ...SCREENS.map((p) => p.route),
    ...Object.keys(UNCHECKED),
  ]);
  const missing = appRoutes().filter((r) => !listed.has(r));
  expect(missing, "páginas sin revisar: sumalas a SCREENS").toEqual([]);
});

/** Un navegador por persona y por forma, con la sesión ya puesta. */
async function browserFor(
  browser: Browser,
  who: Who,
  device: "telefono" | "computadora",
  dark = false,
): Promise<Page> {
  const context = await browser.newContext(
    device === "telefono"
      ? // 320 es el ancho que pide WCAG 1.4.10, y el que queda de una
        // computadora de 640 con el zoom al 200% (§9).
        {
          viewport: { width: 320, height: 640 },
          isMobile: true,
          hasTouch: true,
        }
      : { viewport: { width: 1280, height: 900 } },
  );
  if (dark) await darkPanel(context);
  // La casilla casi nunca se ve; acá se la fuerza para revisarla.
  if (who === "visitante")
    await forceTurnstileKey(context, TURNSTILE_KEYS.casilla);
  const page = await context.newPage();
  if (who === "admin") await signIn(page, admin);
  if (who === "compradora") await signIn(page, customer);
  return page;
}

async function checkScreens(page: Page, screens: Screen[], label: string) {
  for (const p of screens) {
    const url = p.url?.() ?? p.route;
    // No `networkidle`: Turnstile y el servidor de desarrollo nunca dejan
    // la red quieta. Alcanza con que la página haya cargado y hidratado.
    await page.goto(url, { waitUntil: "load" });
    await page.waitForTimeout(500);

    // Si la pantalla mandó a otro lado, axe revisaría la equivocada.
    expect
      .soft(new URL(page.url()).pathname, `${label} ${url} redirigió`)
      .toBe(url.split("?")[0]);

    const findings = await axeFindings(page);
    expect.soft(findings, `${label} ${url}`).toEqual([]);

    // Turnstile llega después de la carga y, con la casilla a la vista,
    // puede ensanchar la página: se mide cuando ya apareció.
    await turnstileShown(page);

    // Sin scroll horizontal de la página entera: una tabla puede deslizarse
    // dentro de su caja, la pantalla no. Contra el ancho pedido y no contra
    // `innerWidth`: con `isMobile`, el navegador agranda la pantalla para
    // que entre lo que sobra, y la resta daría 0.
    const width = page.viewportSize()!.width;
    const overflow = await page.evaluate(
      (w) => document.documentElement.scrollWidth - w,
      width,
    );
    if (!KNOWN_OVERFLOW[p.route]) {
      expect.soft(overflow, `${label} ${url} se sale de costado`).toBe(0);
    }
  }
}

for (const device of ["telefono", "computadora"] as const) {
  for (const who of ["visitante", "compradora"] as const) {
    test(`la tienda, ${who}, en ${device}`, async ({ browser }) => {
      const page = await browserFor(browser, who, device);
      await checkScreens(
        page,
        SCREENS.filter((p) => p.who === who),
        `${who} en ${device}:`,
      );
      await page.context().close();
    });
  }

  for (const dark of [false, true]) {
    const theme = dark ? "oscuro" : "claro";
    test(`el panel, en ${device}, ${theme}`, async ({ browser }) => {
      const page = await browserFor(browser, "admin", device, dark);
      await checkScreens(
        page,
        SCREENS.filter((p) => p.who === "admin"),
        `panel en ${device}, ${theme}:`,
      );
      await page.context().close();
    });
  }
}

/**
 * Los diálogos no están en la página hasta que se abren, así que el recorrido
 * de arriba no los ve. Se abre uno de cada clase y se mira, además, que **el
 * foco entre** y **vuelva al botón** al cerrar con Escape. Ninguno se
 * confirma.
 */
type DialogCase = {
  who: "compradora" | "admin";
  url: () => string;
  button: () => string;
  /** Lo que habilita el botón, si hace falta. */
  before?: (page: Page) => Promise<void>;
};

const DIALOGS: DialogCase[] = [
  {
    who: "compradora",
    url: () => "/carrito",
    button: () => "Vaciar el carrito",
  },
  {
    who: "compradora",
    url: () => `/mi-cuenta/compras/${order.orderNumber}`,
    button: () => "Cancelar el pedido",
  },
  {
    who: "compradora",
    url: () => "/mi-cuenta/direcciones",
    button: () => "Eliminar «Casa»",
  },
  {
    who: "admin",
    url: () => `/admin/usuarios/${customer.id}`,
    button: () => "Restablecer contraseña",
  },
  {
    who: "admin",
    url: () => `/admin/usuarios/${customer.id}`,
    button: () => "Cambiar el rol",
    // Se habilita al elegir un rol distinto del que tiene.
    before: async (page) => {
      const role = page.getByLabel(/^Rol de /);
      const other = await role.evaluate(
        (s: HTMLSelectElement) =>
          [...s.options].find((o) => o.value !== s.value)!.value,
      );
      await role.selectOption(other);
    },
  },
  {
    who: "admin",
    url: () => `/admin/usuarios/${customer.id}`,
    button: () => "Bloquear la cuenta",
  },
  {
    who: "admin",
    url: () => `/admin/ordenes/${order.orderNumber}`,
    button: () => "Finalizar",
  },
  {
    who: "admin",
    url: () => `/admin/ordenes/${order.orderNumber}`,
    button: () => "Cancelar la orden",
  },
  {
    who: "admin",
    url: () => `/admin/ordenes/${order.orderNumber}`,
    button: () => "Agregar un producto",
  },
  {
    who: "admin",
    url: () => "/admin/ordenes/nueva",
    button: () => "Agregar productos",
  },
  {
    who: "admin",
    url: () => "/admin/ordenes/nueva",
    button: () => "Asociar una cuenta",
  },
  {
    who: "admin",
    url: () => "/admin/catalogo/marcas",
    button: () => "Nueva marca",
  },
  {
    who: "admin",
    url: () => "/admin/catalogo/medios-de-pago",
    button: () => "Nuevo medio de pago",
  },
  {
    who: "admin",
    url: () => `/admin/productos/${product.id}`,
    button: () => "Agregar color",
  },
  {
    who: "admin",
    url: () => "/admin/configuracion",
    button: () => "Cerrar la tienda al público",
  },
];

/**
 * A mitad del fundido de entrada, axe mide colores que nadie llega a leer.
 * Las que no terminan nunca —la hilera de la portada— no se esperan.
 */
async function animationsFinished(page: Page) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
}

for (const who of ["compradora", "admin"] as const) {
  test(`los diálogos, ${who}`, async ({ browser }) => {
    const page = await browserFor(browser, who, "computadora");
    for (const d of DIALOGS.filter((x) => x.who === who)) {
      const label = `${d.url()} «${d.button()}»:`;
      await page.goto(d.url(), { waitUntil: "load" });
      // Que termine de hidratar: abierto antes, el diálogo marca con
      // `aria-hidden` lo que React todavía no hidrató, y React lo reporta.
      await page.waitForTimeout(500);
      await d.before?.(page);
      const button = page.getByRole("button", {
        name: d.button(),
        exact: true,
      });
      await button.click();

      const dialog = page.locator('[role="dialog"], [role="alertdialog"]');
      await expect(dialog).toBeVisible();
      await animationsFinished(page);

      const inside = await dialog.evaluate((el) =>
        el.contains(document.activeElement),
      );
      expect.soft(inside, `${label} el foco no entró`).toBe(true);

      expect
        .soft(
          await axeFindings(page, '[role="dialog"], [role="alertdialog"]'),
          label,
        )
        .toEqual([]);

      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect.soft(button, `${label} el foco no volvió`).toBeFocused();
    }
    await page.context().close();
  });
}

/** El selector con buscador tampoco está en la página hasta que se abre. */
test("el selector con buscador, abierto", async ({ browser }) => {
  const page = await browserFor(browser, "admin", "computadora");
  await page.goto("/admin/productos/nuevo", { waitUntil: "load" });
  await page.waitForTimeout(500);

  const selector = page.getByRole("combobox", { name: "Marca" });
  await selector.click();
  const list = page.locator('[data-slot="popover-content"]');
  await expect(list).toBeVisible();
  await animationsFinished(page);

  await expect(
    list.getByRole("combobox"),
    "el foco no entró al buscador",
  ).toBeFocused();
  /*
   * `scrollable-region-focusable` no aplica: es un combobox con
   * `aria-activedescendant`, el foco se queda en el buscador y las flechas
   * mueven la opción. Lo que la regla quiere asegurar se comprueba abajo: con
   * las flechas se llega a la última opción, y se ve.
   */
  expect(
    await axeFindings(page, '[data-slot="popover-content"]', [
      "scrollable-region-focusable",
    ]),
  ).toEqual([]);

  const options = list.locator(".max-h-64 [cmdk-item]");
  const count = await options.count();
  for (let i = 1; i < count; i++) await page.keyboard.press("ArrowDown");
  const last = options.last();
  await expect(last, "las flechas no llegan a la última").toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(last, "la última no se trae a la vista").toBeInViewport();

  await page.keyboard.press("Escape");
  await expect(list).toBeHidden();
  await expect(selector, "el foco no volvió").toBeFocused();
  await page.context().close();
});

test("el drawer de filtros, en la computadora", async ({ browser }) => {
  const page = await browserFor(browser, "visitante", "computadora");
  await page.goto("/productos", { waitUntil: "load" });
  const open = page.getByRole("button", { name: /^Filtros/ });
  const filters = page.getByRole("dialog", { name: "Filtros" });
  await open.click();
  await animationsFinished(page);
  expect.soft(await axeFindings(page), "drawer abierto").toEqual([]);

  // «Ver las…» solo aparece si el grupo tiene más de 8 opciones.
  const seeAll = filters.getByRole("button", { name: /^Ver las/ }).first();
  if (await seeAll.isVisible()) {
    await seeAll.click();
    await expect(
      filters.getByRole("button", { name: "Ver menos" }),
    ).toHaveAttribute("aria-expanded", "true");
    expect.soft(await axeFindings(page), "grupo abierto").toEqual([]);
  }

  await page.keyboard.press("Escape");
  await expect(filters).toBeHidden();
  await expect(open).toBeFocused();
  await page.context().close();
});

test("los filtros del catálogo y el menú del panel, en el teléfono", async ({
  browser,
}) => {
  const shop = await browserFor(browser, "visitante", "telefono");
  await shop.goto("/productos", { waitUntil: "load" });
  await shop.getByRole("button", { name: /^Filtros/ }).click();
  await shop.waitForTimeout(300);
  expect.soft(await axeFindings(shop), "filtros abiertos").toEqual([]);
  await shop.context().close();

  const panel = await browserFor(browser, "admin", "telefono");
  await panel.goto("/admin", { waitUntil: "load" });
  // Cerrado, el menú no toma el foco.
  const open = panel.getByRole("button", { name: "Abrir el menú" });
  const menu = panel.getByRole("complementary", {
    name: "Secciones del panel",
  });
  await expect(menu).toBeHidden();
  await open.focus();
  await panel.keyboard.press("Tab");
  expect
    .soft(
      await panel.evaluate(() => !!document.activeElement?.closest("aside")),
      "el menú cerrado tomó el foco",
    )
    .toBe(false);

  await open.click();
  await expect(menu).toBeVisible();
  await animationsFinished(panel);
  await expect
    .soft(panel.getByRole("button", { name: "Cerrar el menú" }).last())
    .toBeFocused();
  expect.soft(await axeFindings(panel, "aside"), "menú del panel").toEqual([]);
  // Abierto, la página tapada queda inerte.
  await expect(open).toHaveAttribute("aria-expanded", "true");
  for (let i = 0; i < 20; i++) {
    await panel.keyboard.press("Tab");
    expect
      .soft(
        await panel.evaluate(() => !!document.activeElement?.closest("main")),
        "Tab llegó a la página tapada por el menú",
      )
      .toBe(false);
  }
  await panel.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect.soft(open, "el foco no volvió al menú").toBeFocused();
  await panel.context().close();
});
