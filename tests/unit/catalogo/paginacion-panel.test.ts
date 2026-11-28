import { describe, expect, test } from "vitest";

import {
  pageCountFor,
  readCatalogPage,
  PAGE_SIZE,
  pageUrl,
} from "@/modules/catalog/pagination";
import {
  listCategories,
  listColors,
  listBrands,
} from "@/modules/catalog/queries";
import { listPaymentMethods } from "@/modules/settings/queries";

/**
 * Con 3 o 4 filas y un tope de 40 no hay segunda página: se prueba que el
 * total sea el de la tabla y que una página que no existe dé vacío.
 */

const LISTADOS = [
  ["marcas", listBrands],
  ["categorías", listCategories],
  ["colores", listColors],
  ["medios de pago", listPaymentMethods],
] as const;

describe("la URL de una página", () => {
  test("la primera no se escribe: el listado sin tocar es la ruta a secas", () => {
    expect(pageUrl("/admin/catalogo/marcas", 1)).toBe("/admin/catalogo/marcas");
    expect(pageUrl("/admin/catalogo/marcas", 3)).toBe(
      "/admin/catalogo/marcas?pagina=3",
    );
  });

  test("lo que no es una página se descarta en vez de romper la pantalla", () => {
    expect(readCatalogPage({})).toBe(1);
    expect(readCatalogPage({ pagina: "0" })).toBe(1);
    expect(readCatalogPage({ pagina: "-4" })).toBe(1);
    expect(readCatalogPage({ pagina: "hola" })).toBe(1);
    // Un decimal se trunca, no se descarta: `parseInt` corta en el punto.
    expect(readCatalogPage({ pagina: "2.5" })).toBe(2);
    // Un parámetro repetido llega como arreglo y se toma el primero.
    expect(readCatalogPage({ pagina: ["7", "9"] })).toBe(7);
  });

  test("sin filas hay una página, no cero", () => {
    // Con cero, «Página 1 de 0» y el guardia de la pantalla mandaría a la 0.
    expect(pageCountFor(0)).toBe(1);
    expect(pageCountFor(PAGE_SIZE)).toBe(1);
    expect(pageCountFor(PAGE_SIZE + 1)).toBe(2);
  });
});

describe.each(LISTADOS)("el listado de %s", (_nombre, listar) => {
  test("el total es el de la tabla, no el largo de la página", async () => {
    const { items, total } = await listar(1);
    expect(typeof total).toBe("number");
    expect(total).toBeGreaterThanOrEqual(items.length);
    expect(items.length).toBeLessThanOrEqual(PAGE_SIZE);
  });

  test("una página que no existe da vacío, y el total no cambia", async () => {
    const { total } = await listar(1);
    const lejos = await listar(999);
    expect(lejos.items).toHaveLength(0);
    // El total tiene que seguir en pie: es lo que usa la pantalla para mandar
    // a la última página que sí existe.
    expect(lejos.total).toBe(total);
  });
});
