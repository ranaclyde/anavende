import { expect, test, type Page, type Request } from "./support/test";

import {
  buildScenario,
  teardownScenario,
  readOrderStatus,
  readAddress,
  readFavoriteProducts,
  readCartVariants,
  putInCart,
  readOrdersOf,
  type Scenario,
} from "./support/isolation";

/**
 * Aislamiento entre compradores (TS §13.8, §17.2 caso 6). **Bloqueante de la
 * Compuerta F10.** No hay RLS: el filtro por el comprador de la sesión,
 * escrito en cada consulta, es la única barrera entre los datos de uno y los
 * de otro.
 *
 * La compradora A intenta llegar a lo de B por las dos puertas que hay:
 *
 * - **Por la URL**, con el ID de B: tiene que ser 404, igual que algo que no
 *   existe.
 * - **Por las acciones**: se captura una llamada verdadera de A sobre lo
 *   suyo y **se repite cambiando el ID por el de B**. Se verifica en la base
 *   que lo de B quedó como estaba.
 *
 * Cada negativa va con su control (lo de A sí se ve, la acción sí cambió lo
 * de A): un 404 que también le saliera a A no probaría nada.
 *
 * El carrito y los favoritos se direccionan por variante y producto, no por
 * un ID propio: lo que se intenta es quitar algo que **B** tiene.
 *
 * Crear algo a nombre de B no se puede: las acciones toman al comprador de
 * la sesión y sus esquemas descartan los campos de más. La única creación
 * que recibe un ID ajeno es la compra, con la dirección de envío.
 */

test.describe.configure({ mode: "serial" });

let e: Scenario;
let customerPage: Page;

test.beforeAll(async ({ browser }) => {
  e = await buildScenario();

  customerPage = await (await browser.newContext()).newPage();
  await customerPage.goto("/ingresar");
  await customerPage.getByLabel("Email").fill(e.a.email);
  await customerPage.getByLabel("Contraseña").fill(e.a.password);
  await customerPage.getByRole("button", { name: "Ingresar" }).click();
  await customerPage.waitForURL((url) => !url.pathname.startsWith("/ingresar"));
});

test.afterAll(async () => {
  await customerPage?.context().close();
  await teardownScenario();
});

async function capture(trigger: () => Promise<unknown>): Promise<Request> {
  const [request] = await Promise.all([
    customerPage.waitForRequest(
      (r) => r.method() === "POST" && r.headers()["next-action"] !== undefined,
    ),
    trigger(),
  ]);
  await request.response();
  return request;
}

/**
 * El mismo pedido, con la misma sesión, cambiando un valor del cuerpo. Las
 * acciones contestan 200 aun cuando rechazan (`lib/action.ts`): se mira el
 * `ok: false` y, sobre todo, la base. Quitar del carrito o de favoritos algo
 * que no se tiene no es un error, y por eso esas repeticiones no esperan el
 * rechazo.
 */
async function replay(
  request: Request,
  from: string,
  to: string,
  { rejected = true } = {},
): Promise<void> {
  const body = request.postData() ?? "";
  expect(body, "el valor a cambiar viaja en el pedido").toContain(from);

  // La cookie de sesión la pone el contexto, como en el pedido original.
  const {
    cookie,
    "content-length": contentLength,
    host,
    ...headers
  } = await request.allHeaders();
  void [cookie, contentLength, host];

  const response = await customerPage.request.post(request.url(), {
    headers,
    data: body.replaceAll(from, to),
  });
  expect(response.ok()).toBe(true);
  if (rejected) expect(await response.text()).toContain('"ok":false');
}

async function statusOf(route: string): Promise<number | undefined> {
  return (await customerPage.goto(route))?.status();
}

test("la orden y la dirección de otro dan 404", async () => {
  const { a, b } = e;

  expect(await statusOf(`/orden/${a.order.orderNumber}`)).toBe(200);
  expect(await statusOf(`/orden/${b.order.orderNumber}`)).toBe(404);

  expect(await statusOf(`/mi-cuenta/compras/${a.order.orderNumber}`)).toBe(200);
  expect(await statusOf(`/mi-cuenta/compras/${b.order.orderNumber}`)).toBe(404);

  expect(await statusOf(`/mi-cuenta/direcciones/${a.addresses[0]}`)).toBe(200);
  expect(await statusOf(`/mi-cuenta/direcciones/${b.addresses[0]}`)).toBe(404);
});

test("el carrito y los favoritos muestran solo lo propio", async () => {
  const { shared, onlyB } = e;

  for (const route of ["/carrito", "/mi-cuenta/favoritos"]) {
    await customerPage.goto(route);
    await expect(customerPage.getByText(shared.name).first()).toBeVisible();
    await expect(customerPage.getByText(onlyB.name)).toHaveCount(0);
  }

  await customerPage.goto("/mi-cuenta/compras");
  await expect(
    customerPage.getByText(`#${e.a.order.orderNumber}`).first(),
  ).toBeVisible();
  await expect(customerPage.getByText(`#${e.b.order.orderNumber}`)).toHaveCount(
    0,
  );
});

test("no se edita, ni se predetermina, ni se elimina una dirección ajena", async () => {
  const { a, b } = e;
  const before = [
    await readAddress(b.addresses[0]),
    await readAddress(b.addresses[1]),
  ];

  await customerPage.goto(`/mi-cuenta/direcciones/${a.addresses[1]}`);
  const edit = await capture(() =>
    customerPage.getByRole("button", { name: "Guardar dirección" }).click(),
  );
  await replay(edit, a.addresses[1], b.addresses[1]);

  await customerPage.goto("/mi-cuenta/direcciones");
  const makeDefault = await capture(() =>
    customerPage
      .getByRole("button", { name: "Usar como predeterminada «Trabajo»" })
      .click(),
  );
  await expect
    .poll(async () => (await readAddress(a.addresses[1])).is_default)
    .toBe(true);
  await replay(makeDefault, a.addresses[1], b.addresses[1]);

  // «Casa» ya no es la predeterminada, así que se puede eliminar.
  await customerPage.getByRole("button", { name: "Eliminar «Casa»" }).click();
  const deletion = await capture(() =>
    customerPage
      .getByRole("dialog")
      .getByRole("button", { name: "Eliminar", exact: true })
      .click(),
  );
  await expect
    .poll(async () => (await readAddress(a.addresses[0])).deleted_at)
    .not.toBeNull();
  await replay(deletion, a.addresses[0], b.addresses[0]);

  expect([
    await readAddress(b.addresses[0]),
    await readAddress(b.addresses[1]),
  ]).toEqual(before);
});

test("no se cancela un pedido ajeno", async () => {
  const { a, b } = e;

  await customerPage.goto(`/mi-cuenta/compras/${a.order.orderNumber}`);
  await customerPage
    .getByRole("button", { name: "Cancelar el pedido" })
    .click();
  const cancellation = await capture(() =>
    customerPage.getByRole("button", { name: "Sí, cancelarlo" }).click(),
  );
  await expect.poll(() => readOrderStatus(a.order.id)).toBe("cancelada");

  await replay(
    cancellation,
    `"orderNumber":${a.order.orderNumber}`,
    `"orderNumber":${b.order.orderNumber}`,
  );

  expect(await readOrderStatus(b.order.id)).toBe("activa");
});

test("quitar del carrito y de favoritos toca solo lo propio", async () => {
  const { a, b, shared, onlyB } = e;

  await customerPage.goto("/carrito");
  const remove = await capture(() =>
    customerPage
      .getByRole("button", { name: `Quitar ${shared.name} del carrito` })
      .click(),
  );
  await expect
    .poll(() => readCartVariants(a.userId))
    .not.toContain(shared.variantId);
  await replay(remove, shared.variantId, onlyB.variantId, {
    rejected: false,
  });

  await customerPage.goto("/mi-cuenta/favoritos");
  const unmark = await capture(() =>
    customerPage
      .getByRole("button", { name: `Quitar ${shared.name} de favoritos` })
      .click(),
  );
  await expect
    .poll(() => readFavoriteProducts(a.userId))
    .not.toContain(shared.productId);
  await replay(unmark, shared.productId, onlyB.productId, {
    rejected: false,
  });

  expect((await readCartVariants(b.userId)).sort()).toEqual(
    [shared.variantId, onlyB.variantId].sort(),
  );
  expect((await readFavoriteProducts(b.userId)).sort()).toEqual(
    [shared.productId, onlyB.productId].sort(),
  );
});

test("no se compra con la dirección de otro", async () => {
  const { a, b, shared } = e;
  // El test anterior vació el carrito de A. «Casa» ya se eliminó, así que el
  // checkout elige «Trabajo».
  await putInCart(a.userId, shared.variantId);
  const ordersOfA = await readOrdersOf(a.userId);
  const ordersOfB = await readOrdersOf(b.userId);

  // El pedido sale de la pantalla de A y, en el camino, la dirección pasa a
  // ser una de B: lo mismo que mandar el pedido a mano con otro ID.
  await customerPage.route("**/checkout", async (route) => {
    const request = route.request();
    const body = request.postData() ?? "";
    if (
      request.method() !== "POST" ||
      request.headers()["next-action"] === undefined ||
      !body.includes(a.addresses[1])
    ) {
      return route.continue();
    }
    await route.continue({
      postData: body.replaceAll(a.addresses[1], b.addresses[1]),
    });
  });

  const confirm = customerPage.getByRole("button", {
    name: "Confirmar pedido",
  });
  try {
    await customerPage.goto("/checkout");
    await expect(confirm).toBeEnabled();
    await confirm.click();
    await expect(
      customerPage.getByText("Esa dirección ya no está en tu libreta").first(),
    ).toBeVisible();
  } finally {
    // Que la intercepción no quede viva para lo que venga después.
    await customerPage.unrouteAll();
  }

  expect(await readOrdersOf(a.userId)).toEqual(ordersOfA);
  expect(await readOrdersOf(b.userId)).toEqual(ordersOfB);
  expect(await readCartVariants(a.userId)).toEqual([shared.variantId]);

  // El control: sin el cambio, el mismo pedido sí entra, a nombre de A. Antes,
  // que termine el refresco que dispara el rechazo.
  await customerPage.waitForLoadState("networkidle");
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await customerPage.waitForURL(/\/orden\/\d+$/);
  const after = await readOrdersOf(a.userId);
  expect(after).toHaveLength(ordersOfA.length + 1);
  expect(after.at(-1)?.recipient).toBe("Compradora A");
});
