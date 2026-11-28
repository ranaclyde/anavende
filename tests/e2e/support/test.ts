import {
  test as base,
  expect,
  type Browser,
  type BrowserContext,
} from "@playwright/test";

// El `test` de abajo tapa al de Playwright; el resto se reexporta tal cual.
export * from "@playwright/test";

/**
 * El `test` de los E2E, con un control más: la CSP no bloqueó nada
 * (TECHNICAL-SPEC §16). Un origen que falta en `next.config.ts` el navegador
 * lo bloquea en silencio, solo con un aviso en la consola y sin error del
 * lado del servidor.
 *
 * Mira la consola de todos los contextos, no solo el de `page`: varios
 * recorridos abren otro con `browser.newContext()`.
 */

const cspBlocks: string[] = [];

/**
 * Las guías arrancan vistas en todos los contextos: si no, su fondo
 * oscurecido tapa la pantalla. `hints.spec.ts` las prueba con
 * `test.use({ hintsSeen: false })`.
 *
 * La clave y los ids copian los de `components/ui/guided-hints.tsx` y sus
 * pantallas: si cambian allá, los recorridos fallan por el fondo.
 */
const GUIDES = [
  "ficha",
  "checkout",
  "mis-compras",
  "detalle-compra",
  "panel-orden",
  "panel-orden-nueva",
  "panel-producto",
  "panel-devoluciones",
];

async function markGuidesSeen(context: BrowserContext): Promise<void> {
  await context.addInitScript((seen) => {
    try {
      localStorage.setItem("anavende:ayudas:v1", JSON.stringify(seen));
    } catch {
      // Una página sin almacenamiento tampoco abre la guía sola.
    }
  }, GUIDES);
}

function watch(context: BrowserContext): void {
  context.on("console", (message) => {
    const text = message.text();
    if (text.includes("Content Security Policy")) cspBlocks.push(text);
  });
}

export const test = base.extend<
  { watchContext: void },
  { browser: Browser; hintsSeen: boolean }
>({
  // Del worker: la fixture `context` también nace de `browser.newContext`,
  // que es donde se marcan.
  hintsSeen: [true, { option: true, scope: "worker" }],

  browser: [
    async ({ browser, hintsSeen }, use) => {
      const create = browser.newContext.bind(browser);
      browser.newContext = async (options) => {
        const context = await create(options);
        watch(context);
        if (hintsSeen) await markGuidesSeen(context);
        return context;
      };
      await use(browser);
    },
    { scope: "worker" },
  ],

  watchContext: [
    async ({ context }, use) => {
      watch(context);
      await use();
      const found = cspBlocks.splice(0);
      expect(found, "la CSP bloqueó algo").toEqual([]);
    },
    { auto: true },
  ],
});
