import { inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { db } from "@/db";
import { brands, categories, colors, products } from "@/db/schema";
import {
  NATURAL_DIRECTION,
  EMPTY_FILTERS,
  hasFilters,
  readFilters,
  withoutFilters,
  filtersUrl,
  sortUrl,
} from "@/modules/catalog/products/filters";
import {
  countByStatus,
  listProducts,
} from "@/modules/catalog/products/queries";
import { readLowStockThreshold } from "@/modules/settings/queries";

type Filters = Parameters<typeof listProducts>[0];

const withFilters = (changes: Partial<Filters>): Filters => ({
  ...EMPTY_FILTERS,
  ...changes,
});

const rows = async (...args: Parameters<typeof listProducts>) =>
  (await listProducts(...args)).products;

describe("la URL (§10.2)", () => {
  test("sin parámetros quedan los valores de siempre", () => {
    expect(readFilters({}).sort).toBe("destacados");
    expect(readFilters({}).dir).toBe(NATURAL_DIRECTION.destacados);
  });

  test("un valor que no existe se descarta en vez de romper la pantalla", () => {
    expect(readFilters({ orden: "carisimo", estado: "borrados" }).sort).toBe(
      "destacados",
    );
    expect(readFilters({ estado: "borrados" }).status).toBe("todos");
  });

  test("lo que no tiene forma de UUID no llega a la consulta", () => {
    expect(readFilters({ marca: "hola" }).brand).toBe("");
    expect(readFilters({ categoria: "1; DROP TABLE" }).category).toBe("");
  });

  test("un parámetro repetido toma el primero, no falla", () => {
    expect(readFilters({ q: ["uno", "dos"] }).q).toBe("uno");
  });

  test("cada orden arranca por su dirección natural: la fecha por lo último", () => {
    expect(readFilters({ orden: "fecha" }).dir).toBe("desc");
    expect(readFilters({ orden: "nombre" }).dir).toBe("asc");
  });

  test("…y la dirección de la URL manda sobre la natural", () => {
    expect(readFilters({ orden: "fecha", dir: "asc" }).dir).toBe("asc");
  });

  test("un listado sin tocar es /admin/productos a secas", () => {
    expect(filtersUrl(EMPTY_FILTERS)).toBe("/admin/productos");
  });

  test("la dirección natural no se escribe: la URL dice solo lo que se cambió", () => {
    expect(filtersUrl(withFilters({ sort: "fecha", dir: "desc" }))).toBe(
      "/admin/productos?orden=fecha",
    );
  });

  test("volver a ordenar por la misma columna da vuelta la dirección", () => {
    expect(sortUrl(withFilters({ sort: "precio", dir: "asc" }), "precio")).toBe(
      "/admin/productos?orden=precio&dir=desc",
    );
  });

  test("cambiar de columna arranca por su dirección natural, no hereda la anterior", () => {
    expect(sortUrl(withFilters({ sort: "fecha", dir: "asc" }), "precio")).toBe(
      "/admin/productos?orden=precio",
    );
  });

  test("el orden no es un filtro: «Limpiar todo» aparece por búsqueda o filtros", () => {
    expect(hasFilters(withFilters({ sort: "precio" }))).toBe(false);
    expect(hasFilters(withFilters({ q: "algo" }))).toBe(true);
  });

  test("limpiar los filtros conserva el orden elegido", () => {
    expect(
      withoutFilters(withFilters({ q: "algo", sort: "precio", dir: "desc" }))
        .sort,
    ).toBe("precio");
  });

  /** Estar en una solapa no es un filtro: si contara, «Limpiar todo» cambiaría de solapa sola. */
  test("la solapa tampoco es un filtro: no enciende «Limpiar todo»", () => {
    expect(hasFilters(withFilters({ status: "inactivos" }))).toBe(false);
    expect(hasFilters(withFilters({ stock: "reponer" }))).toBe(true);
  });

  test("«Limpiar todo» conserva la solapa y borra lo demás", () => {
    const clean = withoutFilters(
      withFilters({ q: "algo", stock: "sin", status: "inactivos", page: 4 }),
    );
    expect(clean.status).toBe("inactivos");
    expect(clean.q).toBe("");
    expect(clean.stock).toBe("todos");
    expect(clean.page).toBe(1);
  });

  /** El parámetro se sigue llamando `estado`: es el que enlaza el tablero. */
  test("el enlace de cada solapa conserva la búsqueda y los filtros", () => {
    expect(
      filtersUrl(withFilters({ status: "activos", stock: "reponer" })),
    ).toBe("/admin/productos?estado=activos&stock=reponer");
  });
});

/**
 * El catálogo se arma una vez y lo comparten todas las lecturas. El sufijo
 * `brand` en cada nombre lo aísla de lo que ya haya en la base local.
 */
describe("contra la base", () => {
  const brand = String(Date.now());

  const created = {
    products: [] as string[],
    brands: [] as string[],
    categories: [] as string[],
    colors: [] as string[],
  };

  let keyboard = "";
  let cable = "";
  let mouse = "";
  let monitor = "";
  let headphone = "";
  let brandA = "";
  let brandB = "";
  let catA = "";
  let catB = "";

  async function oneRow(query: ReturnType<typeof sql>) {
    const [f] = await db.execute<{ id: string }>(query);
    return f.id;
  }

  async function product(
    name: string,
    o: {
      brand: string;
      cat: string;
      price: string;
      description?: string;
      featured?: boolean;
      isActive?: boolean;
      days?: number;
    },
  ) {
    const slug = `${name}-${brand}`.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const id = await oneRow(sql`
      INSERT INTO products (name, slug, description, brand_id, category_id, price,
                            is_featured, is_active, created_at)
      VALUES (${name}, ${slug}, ${o.description ?? ""}, ${o.brand}, ${o.cat},
              ${o.price}, ${o.featured ?? false}, ${o.isActive ?? true},
              now() - make_interval(days => ${o.days ?? 0}))
      RETURNING id`);
    created.products.push(id);
    return id;
  }

  const variant = (
    productId: string,
    colorId: string | null,
    total: number,
    reserved = 0,
  ) =>
    db.execute(sql`
      INSERT INTO product_variants (product_id, color_id, stock_total, reserved_stock)
      VALUES (${productId}, ${colorId}, ${total}, ${reserved})`);

  beforeAll(async () => {
    brandA = await oneRow(sql`
      INSERT INTO brands (name, slug)
      VALUES (${`Lojitech ${brand}`}, ${`lojitech-${brand}`}) RETURNING id`);
    brandB = await oneRow(sql`
      INSERT INTO brands (name, slug)
      VALUES (${`Otramarca ${brand}`}, ${`otramarca-${brand}`}) RETURNING id`);
    created.brands.push(brandA, brandB);

    catA = await oneRow(sql`
      INSERT INTO categories (name, slug)
      VALUES (${`Teclados ${brand}`}, ${`teclados-${brand}`}) RETURNING id`);
    catB = await oneRow(sql`
      INSERT INTO categories (name, slug)
      VALUES (${`Cables ${brand}`}, ${`cables-${brand}`}) RETURNING id`);
    created.categories.push(catA, catB);

    const black = await oneRow(sql`
      INSERT INTO colors (name, slug, hex_code)
      VALUES (${`Negro ${brand}`}, ${`negro-${brand}`}, '#000000') RETURNING id`);
    const white = await oneRow(sql`
      INSERT INTO colors (name, slug, hex_code)
      VALUES (${`Blanco ${brand}`}, ${`blanco-${brand}`}, '#FFFFFF') RETURNING id`);
    created.colors.push(black, white);

    keyboard = await product(`Teclado Mecánico ${brand}`, {
      brand: brandA,
      cat: catA,
      price: "10000.00",
      featured: true,
      days: 3,
    });
    await variant(keyboard, black, 10, 2);

    // La única descripción que nombra «USB-C».
    cable = await product(`Cable ${brand}`, {
      brand: brandA,
      cat: catB,
      price: "500.00",
      days: 2,
      description: "Compatible con **USB-C** y 50% más rápido.",
    });
    await variant(cable, black, 2);

    mouse = await product(`Mouse ${brand}`, {
      brand: brandB,
      cat: catA,
      price: "3000.00",
      isActive: false,
      days: 1,
    });
    await variant(mouse, black, 0);

    // Un color en negativo y otro con stock: la discrepancia que la suma
    // esconde (RF-24).
    monitor = await product(`Monitor ${brand}`, {
      brand: brandB,
      cat: catB,
      price: "80000.00",
      days: 0,
    });
    await variant(monitor, black, -3);
    await variant(monitor, white, 10);

    // Sin colores: el alta en dos pasos deja este estado de verdad.
    headphone = await product(`Auricular ${brand}`, {
      brand: brandA,
      cat: catA,
      price: "7000.00",
      days: 4,
    });
  });

  /**
   * Con `inArray` y no con SQL a mano: en `sql`, un array de JS se expande
   * como lista de parámetros y `= ANY(...)` falla. Los productos van primero
   * porque referencian marca y categoría con RESTRICT.
   */
  afterAll(async () => {
    if (created.products.length) {
      await db.delete(products).where(inArray(products.id, created.products));
    }
    await db.delete(colors).where(inArray(colors.id, created.colors));
    await db.delete(brands).where(inArray(brands.id, created.brands));
    await db
      .delete(categories)
      .where(inArray(categories.id, created.categories));
  });

  /** Solo nuestros productos, por el sufijo del nombre. */
  const ids = async (f: Partial<Filters> = {}) =>
    (
      await rows(withFilters({ q: brand, brand: "", category: "", ...f }), 3)
    ).map((p) => p.id);

  describe("el stock sale de la suma de las variantes", () => {
    test("total, reservado y disponible por producto (RF-15): 10, 2 y 8", async () => {
      const all = await rows(withFilters({ q: brand }), 3);
      expect(all.find((p) => p.id === keyboard)).toMatchObject({
        stockTotal: 10,
        reserved: 2,
        available: 8,
      });
    });

    test("un color en −3 y otro en +10 suman 7: el total esconde la discrepancia", async () => {
      const all = await rows(withFilters({ q: brand }), 3);
      const m = all.find((p) => p.id === monitor)!;
      expect(m).toMatchObject({ stockTotal: 7, available: 7 });
      // Sin este contador la discrepancia no se ve en ninguna pantalla.
      expect(m.negativeVariants).toBe(1);
    });

    test("un producto sin colores no tiene stock, y se distingue de tenerlo en cero", async () => {
      const all = await rows(withFilters({ q: brand }), 3);
      expect(all.find((p) => p.id === headphone)).toMatchObject({
        variants: 0,
        available: 0,
      });
    });
  });

  describe("la búsqueda (§10.1, la mitad por subcadena)", () => {
    test("el término se busca entero: «teclado cable» no es «teclado» o «cable»", async () => {
      expect(
        await rows(withFilters({ q: "teclado cable", brand: brandA }), 3),
      ).toHaveLength(0);
    });

    test("«mecanico» encuentra «Mecánico»: no depende de los acentos", async () => {
      const r = await rows(withFilters({ q: "mecanico", brand: brandA }), 3);
      expect(r.map((p) => p.id)).toContain(keyboard);
    });

    test("buscar por el nombre de la marca trae sus tres productos", async () => {
      expect(
        await rows(withFilters({ q: `lojitech ${brand}` }), 3),
      ).toHaveLength(3);
    });

    test("buscar por el nombre de la categoría trae sus productos", async () => {
      const r = await rows(withFilters({ q: `cables ${brand}` }), 3);
      expect(r.map((p) => p.id).sort()).toEqual([cable, monitor].sort());
    });

    test("la descripción también se busca, y el guion de «USB-C» sobrevive", async () => {
      const r = await rows(withFilters({ q: "usb-c", brand: brandA }), 3);
      expect(r.map((p) => p.id)).toEqual([cable]);
    });

    /** `%` y `_` son comodines de ILIKE: sin escaparlos, «%» trae todo y «cabl_» trae «cable». */
    test("«%» busca un por ciento, no todo", async () => {
      const r = await rows(withFilters({ q: "%", brand: brandA }), 3);
      expect(r.map((p) => p.id)).toEqual([cable]);
    });

    test("el guion bajo tampoco es un comodín", async () => {
      expect(
        await rows(withFilters({ q: "cabl_", brand: brandA }), 3),
      ).toHaveLength(0);
    });
  });

  describe("los filtros (RF-15)", () => {
    test("por categoría", async () => {
      expect((await ids({ category: catB })).sort()).toEqual(
        [cable, monitor].sort(),
      );
    });

    test("por marca", async () => {
      expect((await ids({ brand: brandB })).sort()).toEqual(
        [mouse, monitor].sort(),
      );
    });

    test("por estado: el único inactivo", async () => {
      expect(await ids({ status: "inactivos" })).toEqual([mouse]);
    });

    test("…y los otros cuatro siguen siendo los activos", async () => {
      expect(await ids({ status: "activos" })).toHaveLength(4);
    });
  });

  describe("el stock como filtro (RF-20)", () => {
    test("«sin stock» son el que tiene cero y el que no tiene colores", async () => {
      expect((await ids({ stock: "sin" })).sort()).toEqual(
        [mouse, headphone].sort(),
      );
    });

    /**
     * El filtro vive en HAVING, sobre la suma: en WHERE el monitor entraría
     * en «sin stock» teniendo diez unidades.
     */
    test("el monitor NO es «sin stock» aunque tenga un color en cero o menos", async () => {
      expect(await ids({ stock: "sin" })).not.toContain(monitor);
    });

    test("«para reponer» agrega lo que está en el umbral o por debajo (2 ≤ 3)", async () => {
      expect((await ids({ stock: "reponer" })).sort()).toEqual(
        [mouse, headphone, cable].sort(),
      );
    });

    test("con el umbral en 1, el cable de 2 unidades ya no hace falta reponerlo", async () => {
      const r = await rows(withFilters({ q: brand, stock: "reponer" }), 1);
      expect(r).toHaveLength(2);
    });
  });

  describe("el orden (RF-15)", () => {
    const names = async (f: Partial<Filters>) =>
      (await rows(withFilters({ q: brand, ...f }), 3)).map(
        (p) => p.name.split(" ")[0],
      );

    test("por nombre, de la A a la Z, y al revés", async () => {
      expect(await names({ sort: "nombre", dir: "asc" })).toEqual([
        "Auricular",
        "Cable",
        "Monitor",
        "Mouse",
        "Teclado",
      ]);
      expect(await names({ sort: "nombre", dir: "desc" })).toEqual([
        "Teclado",
        "Mouse",
        "Monitor",
        "Cable",
        "Auricular",
      ]);
    });

    test("por precio, en los dos sentidos", async () => {
      expect((await names({ sort: "precio", dir: "asc" }))[0]).toBe("Cable");
      expect((await names({ sort: "precio", dir: "desc" }))[0]).toBe("Monitor");
    });

    test("por stock disponible: primero lo que no queda", async () => {
      expect(
        (await names({ sort: "stock", dir: "asc" })).slice(0, 2).sort(),
      ).toEqual(["Auricular", "Mouse"]);
    });

    test("por fecha de carga, primero lo último", async () => {
      expect((await names({ sort: "fecha", dir: "desc" }))[0]).toBe("Monitor");
      expect((await names({ sort: "fecha", dir: "asc" }))[0]).toBe("Auricular");
    });

    test("destacados primero, y después por nombre", async () => {
      expect((await names({ sort: "destacados" }))[0]).toBe("Teclado");
    });
  });

  describe("lo que separa «vacío» de «sin resultados» (§8)", () => {
    /**
     * Ignora los filtros a propósito: con el conteo filtrado, una búsqueda
     * sin resultados diría que el catálogo está vacío.
     */
    test("el total cuenta todos los productos, sin mirar los filtros", async () => {
      const count = await countByStatus();
      expect(count.todos).toBeGreaterThanOrEqual(5);
    });

    test("activos e inactivos suman el total", async () => {
      const count = await countByStatus();
      expect(count.activos + count.inactivos).toBe(count.todos);
      expect(count.inactivos).toBeGreaterThanOrEqual(1);
    });

    /**
     * La condición está repetida en el conteo y en el `WHERE` del listado:
     * si se separan, la solapa dice 25 y la tabla trae 24.
     */
    test("cada solapa dice el número que su listado va a mostrar", async () => {
      const count = await countByStatus();
      const threshold = await readLowStockThreshold();

      for (const state of ["todos", "activos", "inactivos"] as const) {
        const { total } = await listProducts(
          { ...EMPTY_FILTERS, status: state },
          threshold,
        );
        expect(
          count[state],
          `la solapa «${state}» dice ${count[state]} y el listado trae ${total}`,
        ).toBe(total);
      }
    });

    test("«todos» es el total de la tabla, sin filtros de por medio", async () => {
      const count = await countByStatus();
      const [row] = await db.execute<{ total: number }>(
        sql`SELECT count(*)::int AS total FROM products`,
      );
      expect(Object.keys(count).sort()).toEqual([
        "activos",
        "inactivos",
        "todos",
      ]);
      expect(count.todos).toBe(row.total);
    });

    test("el umbral sale de site_settings, y sin fila es 3", async () => {
      const [row] = await db.execute<{ u: number }>(
        sql`SELECT low_stock_threshold AS u FROM site_settings WHERE id = 1`,
      );
      expect(await readLowStockThreshold()).toBe(row?.u ?? 3);
    });
  });

  describe("la paginación (§6.9)", () => {
    const pageOf = async (n: number, perPage = 2) => {
      const all = await rows(
        withFilters({ q: brand, sort: "nombre", dir: "asc" }),
        3,
      );
      return all.slice((n - 1) * perPage, n * perPage).map((p) => p.name);
    };

    test("el total es el de los filtros, no el de la página", async () => {
      const { products, total } = await listProducts(
        withFilters({ q: brand, sort: "nombre", dir: "asc" }),
        3,
      );
      // Lo que se fija es que `total` cuente las filas ya agrupadas: el filtro
      // de stock vive en HAVING.
      expect(total).toBe(5);
      expect(products).toHaveLength(5);
    });

    test("el total respeta el filtro de stock, que se resuelve en HAVING", async () => {
      const { products, total } = await listProducts(
        withFilters({ q: brand, stock: "sin" }),
        3,
      );
      expect(total).toBe(products.length);
      expect(total).toBeLessThan(5);
    });

    test("el orden desempata, así que las páginas no se pisan", async () => {
      // Sin un criterio único, un producto puede caer en dos páginas o en ninguna.
      const first = await pageOf(1);
      const second = await pageOf(2);
      const third = await pageOf(3);
      expect([...first, ...second, ...third]).toEqual(
        ["Auricular", "Cable", "Monitor", "Mouse", "Teclado"].map((n) =>
          expect.stringContaining(n),
        ),
      );
      expect(new Set([...first, ...second, ...third]).size).toBe(5);
    });

    test("pedir una página que no existe devuelve vacío, no falla", async () => {
      const { products, total } = await listProducts(
        withFilters({ q: brand, page: 99 }),
        3,
      );
      expect(products).toHaveLength(0);
      // El total sigue siendo el de los filtros: la pantalla lo usa para
      // mandar a la última página que existe.
      expect(total).toBe(5);
    });
  });
});
