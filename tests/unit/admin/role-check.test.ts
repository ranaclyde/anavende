import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, test } from "vitest";

/**
 * El layout de `/admin` no alcanza: Next renderiza la página en paralelo y
 * sus datos viajan aunque el layout dé 404 (TS §13.3). Este test impide que
 * una página nueva se agregue sin el control; mira el texto del archivo, y el
 * ataque de verdad lo prueba `tests/e2e/admin-access.spec.ts`.
 */

const ROOT = join(process.cwd(), "app", "admin");

function listPages(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((e) => {
    const route = join(folder, e.name);
    if (e.isDirectory()) return listPages(route);
    return e.name === "page.tsx" ? [route] : [];
  });
}

/** El cuerpo de una función exportada, desde su firma hasta el final del archivo. */
function sliceFrom(text: string, signature: RegExp): string | null {
  const m = signature.exec(text);
  return m ? text.slice(m.index) : null;
}

/**
 * Antes de `await requireAdmin()` solo puede estar la firma: lo que se leyera
 * antes ya habría corrido para quien no es administradora.
 */
function checkComesFirst(body: string): boolean {
  const opening = body.search(/\) (?::[^{]*)?\{\n/);
  if (opening === -1) return false;
  const rest = body.slice(body.indexOf("{\n", opening) + 2);
  // También desestructurado (`const { profile } = …`), sin valores por
  // omisión: uno de esos podría correr algo antes de la guardia.
  return /^\s*(?:const (?:\w+|\{[\w\s,:]*\}) = )?await requireAdmin\(\);/.test(
    rest,
  );
}

const all = listPages(ROOT);

describe("el control de rol del panel", () => {
  test("encuentra las páginas", () => {
    expect(all.length).toBeGreaterThanOrEqual(20);
  });

  test.each(all.map((p) => [relative(process.cwd(), p), p]))(
    "%s lo llama antes que nada",
    (_, route) => {
      const text = readFileSync(route, "utf8");

      const page = sliceFrom(text, /^export default async function \w+\(/m);
      expect(page, "la página es una función async").not.toBeNull();
      expect(checkComesFirst(page!)).toBe(true);

      // Los metadatos corren en paralelo con la página: si leen la base,
      // también filtran.
      const metadata = sliceFrom(
        text,
        /^export async function generateMetadata\(/m,
      );
      if (metadata) expect(checkComesFirst(metadata)).toBe(true);
    },
  );
});
