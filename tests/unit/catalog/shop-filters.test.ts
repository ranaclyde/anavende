import { randomUUID } from "node:crypto";

import { describe, expect, test } from "vitest";

import {
  EMPTY_SHOP_FILTERS,
  MAX_PER_FILTER,
  toggle,
  asCategoryFilter,
  countShopFilters,
  hasShopFilters,
  readShopFilters,
  searchParamsFromUrl,
  urlWithChange,
  categoryUrl,
  pageUrl,
  shopUrl,
  urlWithoutFilters,
  type ShopFilters,
} from "@/modules/catalog/products/shop-filters";

/**
 * La única fuente del estado del catálogo: lo que se lee de la dirección y lo
 * que se escribe en ella tienen que coincidir, o queda un filtro puesto que no
 * se puede sacar.
 */
const A = "logitech";
const B = "hyperx";
const C = "cooler-master";

function params(url: string): Record<string, string | string[]> {
  const query = new URL(url, "http://x").searchParams;
  const output: Record<string, string | string[]> = {};
  for (const key of new Set(query.keys())) {
    const values = query.getAll(key);
    output[key] = values.length > 1 ? values : values[0];
  }
  return output;
}

describe("multiselección", () => {
  test("un parámetro repetido llega como lista, en orden", () => {
    const f = readShopFilters({ marca: [A, B] });
    expect(f.brand).toEqual([A, B]);
  });

  test("uno solo también, sin obligar a quien llama a envolverlo", () => {
    expect(readShopFilters({ marca: A }).brand).toEqual([A]);
  });

  test("los repetidos se descartan: dos veces la misma marca es una", () => {
    expect(readShopFilters({ marca: [A, B, A] }).brand).toEqual([A, B]);
  });

  test("los slugs se normalizan a minúsculas", () => {
    // El chip compara por igualdad: en mayúsculas el filtro quedaría aplicado
    // y sin chip que lo saque.
    expect(readShopFilters({ color: A.toUpperCase() }).color).toEqual([A]);
  });

  test("lo que no tiene forma de slug se descarta y no llega a la consulta", () => {
    // La forma de `slugify`: minúsculas, números y guiones simples, hasta 60.
    const f = readShopFilters({
      marca: [
        "cooler master",
        A,
        "'; DROP TABLE products; --",
        "-logitech",
        "logi--tech",
        "x".repeat(61),
      ],
    });
    expect(f.brand).toEqual([A]);
  });

  test("hay un tope de valores por filtro", () => {
    const many = Array.from({ length: MAX_PER_FILTER + 15 }, () =>
      randomUUID(),
    );
    expect(readShopFilters({ marca: many }).brand).toHaveLength(MAX_PER_FILTER);
  });

  test("`alternar` pone, saca, y respeta el tope", () => {
    expect(toggle([], A)).toEqual([A]);
    expect(toggle([A, B], C)).toEqual([A, B, C]);
    expect(toggle([A, B], A)).toEqual([B]);

    const full = Array.from({ length: MAX_PER_FILTER }, () => randomUUID());
    expect(toggle(full, A)).toHaveLength(MAX_PER_FILTER);
    expect(toggle(full, full[0])).toHaveLength(MAX_PER_FILTER - 1);
  });
});

describe("rango de precio", () => {
  test("se leen los dos bordes", () => {
    const f = readShopFilters({ precioMin: "5000", precioMax: "20000" });
    expect([f.minPrice, f.maxPrice]).toEqual([5000, 20000]);
  });

  test("un borde solo es válido", () => {
    expect(readShopFilters({ precioMin: "5000" }).maxPrice).toBeNull();
    expect(readShopFilters({ precioMax: "5000" }).minPrice).toBeNull();
  });

  test("un rango al revés se da vuelta en vez de descartarse", () => {
    const f = readShopFilters({ precioMin: "20000", precioMax: "5000" });
    expect([f.minPrice, f.maxPrice]).toEqual([5000, 20000]);
  });

  test("lo que no es un número se descarta", () => {
    expect(readShopFilters({ precioMin: "cinco mil" }).minPrice).toBeNull();
    expect(readShopFilters({ precioMin: "" }).minPrice).toBeNull();
    expect(readShopFilters({ precioMin: "-100" }).minPrice).toBeNull();
  });

  test("un número más grande que la columna se descarta", () => {
    // `formatMoney`, que pinta el chip, tira una excepción con once dígitos
    // enteros: sin este corte, la página se rompe en vez de no filtrar.
    expect(readShopFilters({ precioMax: "9999999999" }).maxPrice).toBe(
      9_999_999_999,
    );
    expect(readShopFilters({ precioMax: "99999999999" }).maxPrice).toBeNull();
  });
});

describe("la dirección", () => {
  test("un catálogo sin tocar es `/productos` a secas", () => {
    expect(shopUrl({})).toBe("/productos");
  });

  test("los multivalor se escriben repetidos", () => {
    const url = shopUrl({ brand: [A, B] });
    expect(params(url).marca).toEqual([A, B]);
  });

  test("ida y vuelta: lo que se escribe es lo que se lee", () => {
    const original: ShopFilters = {
      section: null,
      q: "teclado mecánico",
      category: [A],
      brand: [B, C],
      color: [A, C],
      minPrice: 5000,
      maxPrice: 20000,
      onSale: true,
      sort: "precio-desc",
      page: 3,
    };
    expect(readShopFilters(params(shopUrl(original)))).toEqual(original);
  });

  test("cambiar un filtro vuelve a la página 1", () => {
    const f = { ...EMPTY_SHOP_FILTERS, pagina: 4 };
    expect(params(urlWithChange(f, { brand: [A] })).pagina).toBeUndefined();
  });

  test("cambiar de página conserva todo lo demás", () => {
    const f: ShopFilters = {
      ...EMPTY_SHOP_FILTERS,
      brand: [A, B],
      maxPrice: 9000,
      sort: "nombre",
    };
    const p = params(pageUrl(f, 2));
    expect(p.marca).toEqual([A, B]);
    expect(p.precioMax).toBe("9000");
    expect(p.orden).toBe("nombre");
    expect(p.pagina).toBe("2");
  });
});

describe("el contador del botón «Filtros»", () => {
  const withFilters = (change: Partial<ShopFilters>): ShopFilters => ({
    ...EMPTY_SHOP_FILTERS,
    ...change,
  });

  test("cuenta valores y no grupos", () => {
    // Contando grupos, sacar una de dos marcas dejaría el número quieto.
    expect(countShopFilters(withFilters({ brand: [A, B] }))).toBe(2);
    expect(countShopFilters(withFilters({ brand: [A], color: [B, C] }))).toBe(
      3,
    );
  });

  test("la búsqueda no cuenta, porque tiene su propio campo a la vista", () => {
    expect(countShopFilters(withFilters({ q: "teclado" }))).toBe(0);
    expect(hasShopFilters(withFilters({ q: "teclado" }))).toBe(true);
  });

  test("el precio cuenta una vez, tenga uno o dos bordes", () => {
    expect(countShopFilters(withFilters({ minPrice: 100 }))).toBe(1);
    expect(
      countShopFilters(withFilters({ minPrice: 100, maxPrice: 900 })),
    ).toBe(1);
  });

  test("sin nada puesto no hay nada que limpiar", () => {
    expect(hasShopFilters(EMPTY_SHOP_FILTERS)).toBe(false);
    expect(hasShopFilters(withFilters({ maxPrice: 1 }))).toBe(true);
  });
});

/**
 * La categoría de la página no es un filtro: si se colara en la dirección o
 * en el contador, la página aparecería filtrada por sí misma, con un chip
 * para sacarse y `noindex`.
 */
describe("la página de una categoría", () => {
  test("todo lo que se arma desde ahí se queda en la categoría", () => {
    const f = readShopFilters({ marca: A }, "auriculares");
    expect(shopUrl(f)).toBe("/categorias/auriculares?marca=logitech");
    expect(urlWithChange(f, { sort: "nombre" })).toBe(
      "/categorias/auriculares?marca=logitech&orden=nombre",
    );
    expect(pageUrl(f, 2)).toBe(
      "/categorias/auriculares?marca=logitech&pagina=2",
    );
  });

  test("la categoría no va en la dirección: la dice la ruta", () => {
    expect(shopUrl({ section: "auriculares" })).toBe(
      categoryUrl("auriculares"),
    );
  });

  test("un ?categoria= en la dirección no se suma a la de la página", () => {
    const f = readShopFilters({ categoria: "teclados" }, "auriculares");
    expect(f.category).toEqual([]);
    expect(f.section).toBe("auriculares");
  });

  test("no cuenta como filtro, no hay nada que limpiar", () => {
    const f = readShopFilters({}, "auriculares");
    expect(countShopFilters(f)).toBe(0);
    expect(hasShopFilters(f)).toBe(false);
  });

  test("«Limpiar todo» deja en la categoría, con el orden elegido", () => {
    const f = readShopFilters(
      { marca: [A, B], q: "inalámbrico", orden: "precio-asc", pagina: "3" },
      "auriculares",
    );
    expect(urlWithoutFilters(f)).toBe(
      "/categorias/auriculares?orden=precio-asc",
    );
  });

  test("en /productos todo sigue como antes", () => {
    const f = readShopFilters({ categoria: "teclados" });
    expect(f.section).toBeNull();
    expect(shopUrl(f)).toBe("/productos?categoria=teclados");
    expect(urlWithoutFilters(f)).toBe("/productos");
  });
});

/**
 * `Object.fromEntries` se queda con el último valor de cada parámetro
 * repetido: buscar con dos marcas puestas borraría una.
 */
describe("leer la dirección del navegador", () => {
  test("los parámetros repetidos llegan enteros", () => {
    const params = new URLSearchParams(
      "?categoria=teclados&categoria=mouses&marca=a&marca=b&color=negro&color=rojo&q=x",
    );
    const f = readShopFilters(searchParamsFromUrl(params));
    expect(f.category).toEqual(["teclados", "mouses"]);
    expect(f.brand).toEqual(["a", "b"]);
    expect(f.color).toEqual(["negro", "rojo"]);
    expect(f.q).toBe("x");
  });

  test("buscar conserva todos los filtros puestos", () => {
    const params = new URLSearchParams("?marca=a&marca=b&color=negro");
    const f = readShopFilters(searchParamsFromUrl(params));
    expect(urlWithChange(f, { q: "teclado" })).toBe(
      "/productos?q=teclado&marca=a&marca=b&color=negro",
    );
  });
});

/**
 * En la página de una categoría, el grupo «Categoría» del drawer suma y saca
 * como en `/productos`, con la de la página como un chip marcado más.
 */
describe("el grupo «Categoría» en la página de una categoría", () => {
  const inHeadphones = readShopFilters(
    { marca: A, orden: "nombre", pagina: "2" },
    "auriculares",
  );
  const base = asCategoryFilter(inHeadphones);

  test("la de la página es una categoría elegida, y se sale de la página", () => {
    expect(base.section).toBeNull();
    expect(base.category).toEqual(["auriculares"]);
  });

  test("elegir otra la suma y lleva a /productos con todo lo demás", () => {
    expect(
      urlWithChange(base, { category: toggle(base.category, "teclados") }),
    ).toBe(
      "/productos?categoria=auriculares&categoria=teclados&marca=logitech&orden=nombre",
    );
  });

  test("destildar la de la página lleva a /productos con el resto", () => {
    expect(
      urlWithChange(base, {
        category: toggle(base.category, "auriculares"),
      }),
    ).toBe("/productos?marca=logitech&orden=nombre");
  });

  test("en /productos no cambia nada", () => {
    const f = readShopFilters({ categoria: "teclados" });
    expect(asCategoryFilter(f)).toBe(f);
  });
});
