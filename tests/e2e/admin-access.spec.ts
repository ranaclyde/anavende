import { expect, test, type Page, type Request } from "./support/test";

import {
  testData,
  suffix,
  type Account,
  type Order,
} from "./support/test-data";
import { signIn } from "./support/session";

/**
 * Un comprador no lee nada del panel (TS §13.3, §16). Next renderiza el
 * layout y la página en paralelo, así que un control de rol solo en el
 * layout de `/admin` no alcanza:
 *
 * - Pidiendo la página, el 404 llega **con los datos de la página adentro
 *   del HTML**.
 * - Repitiendo la navegación interna (RSC, con `Next-Router-State-Tree`), el
 *   layout ni corre: 200 y la página entera.
 *
 * Por eso se mira el contenido de la respuesta y no el código. La marca es el
 * nombre único de una tercera cuenta, que solo aparece si el panel la listó.
 *
 * Las cabeceras de la navegación se capturan de una administradora porque no
 * son secretas: cualquiera que haya visto el panel las conoce.
 */

test.describe.configure({ mode: "serial" });

const db = testData();
let admin: Account;
let customer: Account;
let third: Account;
let order: Order;

test.beforeAll(async () => {
  admin = await db.createAccount("Ana", "admin");
  customer = await db.createAccount("Curioso");
  third = await db.createAccount(`Tercera${suffix()}`);

  const brandId = await db.createBrand(`Marca ${suffix()}`);
  const categoryId = await db.createCategory(`Rubro ${suffix()}`);
  const color = await db.createColor(`Color ${suffix()}`, "#123456");
  const product = await db.createProduct({
    name: `Producto ${suffix()}`,
    brand: "Marca",
    brandId,
    categoryId,
    price: "1000.00",
    colors: [color],
    stock: 3,
  });
  order = await db.createOrder(third, [
    {
      product,
      variant: product.variants[0],
      quantity: 1,
      price: "1000.00",
    },
  ]);
});

test.afterAll(async () => {
  await db.teardown();
});

/**
 * Las que muestran datos de la tercera cuenta; el inicio muestra solo
 * números. Que todas tengan el control lo dice `control-de-rol.test.ts`.
 */
function listPages(): string[] {
  return [
    "/admin/usuarios",
    `/admin/usuarios/${third.id}`,
    "/admin/ordenes",
    `/admin/ordenes/${order.orderNumber}`,
  ];
}

/** La navegación interna a `ruta`, tal como la pide el navegador. */
async function navigation(targetPage: Page, route: string): Promise<Request> {
  const [request] = await Promise.all([
    targetPage.waitForRequest(
      (r) => new URL(r.url()).pathname === route && !!r.headers()["rsc"],
    ),
    targetPage.evaluate((r) => {
      // El enrutador de Next: lo mismo que hace un `<Link>` al tocarlo.
      (
        window as unknown as { next: { router: { push(r: string): void } } }
      ).next.router.push(r);
    }, route),
  ]);
  return request;
}

test("la administradora sí ve a la tercera cuenta", async ({ page }) => {
  await signIn(page, admin);
  for (const route of listPages()) {
    const response = await page.request.get(route);
    expect(response.status(), route).toBe(200);
    expect(await response.text(), route).toContain(third.name);
  }
});

test("un comprador no la ve, ni pidiendo la página ni navegando", async ({
  page,
  browser,
}) => {
  await signIn(page, admin);
  await page.goto("/admin");
  const captured: Record<string, Record<string, string>> = {};
  for (const route of listPages()) {
    const request = await navigation(page, route);
    const {
      cookie,
      host,
      "content-length": contentLength,
      ...headers
    } = await request.allHeaders();
    void [cookie, host, contentLength];
    captured[route] = headers;
  }

  const snoop = await (await browser.newContext()).newPage();
  try {
    await signIn(snoop, customer);

    for (const route of listPages()) {
      const regular = await snoop.request.get(route, { maxRedirects: 0 });
      expect(regular.status(), route).toBe(404);
      expect(await regular.text(), route).not.toContain(third.name);

      const headers = captured[route];
      if (!headers) continue;
      const rsc = await snoop.request.get(`${route}?_rsc=e2e`, {
        headers,
        maxRedirects: 0,
      });
      expect(await rsc.text(), `${route} por RSC`).not.toContain(third.name);
    }
  } finally {
    await snoop.context().close();
  }
});
