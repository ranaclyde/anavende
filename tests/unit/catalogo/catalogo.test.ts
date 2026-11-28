import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { db } from "@/db";
import {
  EMPTY_SHOP_FILTERS,
  type ShopFilters,
} from "@/modules/catalog/products/shop-filters";
import {
  readFilterOptions,
  readCatalogPageProducts,
} from "@/modules/catalog/products/shop";
import { slugify } from "@/lib/slug";

/**
 * Contra Postgres de verdad: si la suma dentro de un grupo, el cruce entre
 * grupos o el precio final fallan, no hay error, hay una grilla con productos
 * de más o de menos.
 *
 * Todos los casos buscan por un token propio: la base local tiene catálogo
 * sembrado, y contar sin acotar depende del último seed.
 */

const T = `zzt${randomUUID().slice(0, 8)}`;

/**
 * El slug de cada marca, categoría y color, por id. El filtro de la tienda va
 * por slug: `buscar` traduce, como lo haría la URL.
 */
const slugDe = new Map<string, string>();
const slug = (nombre: string) => slugify(`${nombre}-${T}`);

const creados = {
  productos: [] as string[],
  marcas: [] as string[],
  categorias: [] as string[],
  colores: [] as string[],
};

async function unaMarca(nombre: string): Promise<string> {
  const [fila] = await db.execute<{ id: string }>(sql`
    INSERT INTO brands (name, slug)
    VALUES (${`${nombre} ${T}`}, ${slug(nombre)})
    RETURNING id`);
  creados.marcas.push(fila.id);
  slugDe.set(fila.id, slug(nombre));
  return fila.id;
}

async function unaCategoria(nombre: string): Promise<string> {
  const [fila] = await db.execute<{ id: string }>(sql`
    INSERT INTO categories (name, slug)
    VALUES (${`${nombre} ${T}`}, ${slug(nombre)})
    RETURNING id`);
  creados.categorias.push(fila.id);
  slugDe.set(fila.id, slug(nombre));
  return fila.id;
}

/** El nombre lleva sufijo: `colors_name_key` es único por `lower(name)`. */
async function unColor(nombre: string): Promise<string> {
  const [fila] = await db.execute<{ id: string }>(sql`
    INSERT INTO colors (name, slug, hex_code)
    VALUES (${`${nombre} ${T}`}, ${slug(nombre)}, '#1c1e21')
    RETURNING id`);
  creados.colores.push(fila.id);
  slugDe.set(fila.id, slug(nombre));
  return fila.id;
}

async function unProducto(p: {
  slug: string;
  marca: string;
  categoria: string;
  precio: string;
  descuento?: string;
  colores?: string[];
}): Promise<string> {
  const [fila] = await db.execute<{ id: string }>(sql`
    INSERT INTO products (name, slug, brand_id, category_id, price, discount)
    VALUES (${`${T} ${p.slug}`}, ${`${T}-${p.slug}`},
            ${p.marca}, ${p.categoria}, ${p.precio}, ${p.descuento ?? "0.00"})
    RETURNING id`);
  creados.productos.push(fila.id);

  for (const colorId of p.colores ?? []) {
    await db.execute(sql`
      INSERT INTO product_variants (product_id, color_id, stock_total)
      VALUES (${fila.id}, ${colorId}, 5)`);
  }

  return fila.id;
}

let catA: string, catB: string;
let marcaX: string, marcaY: string;
let rojo: string, verde: string;

beforeAll(async () => {
  [catA, catB] = [await unaCategoria("Rubro A"), await unaCategoria("Rubro B")];
  [marcaX, marcaY] = [await unaMarca("Marca X"), await unaMarca("Marca Y")];
  [rojo, verde] = [await unColor("Rojo"), await unColor("Verde")];

  // Precio FINAL: 1000, 4000, 20000 y 50000. El segundo es el que separa
  // «precio» de «precio final»: sale 5000 y se vende a 4000.
  await unProducto({
    slug: "uno",
    marca: marcaX,
    categoria: catA,
    precio: "1000.00",
    colores: [rojo],
  });
  await unProducto({
    slug: "dos",
    marca: marcaY,
    categoria: catA,
    precio: "5000.00",
    descuento: "1000.00",
    colores: [verde],
  });
  await unProducto({
    slug: "tres",
    marca: marcaX,
    categoria: catB,
    precio: "20000.00",
    colores: [rojo, verde],
  });
  await unProducto({
    slug: "cuatro",
    marca: marcaY,
    categoria: catB,
    precio: "50000.00",
  });
});

afterAll(async () => {
  for (const id of creados.productos) {
    await db.execute(sql`DELETE FROM products WHERE id = ${id}`);
  }
  for (const id of creados.marcas) {
    await db.execute(sql`DELETE FROM brands WHERE id = ${id}`);
  }
  for (const id of creados.categorias) {
    await db.execute(sql`DELETE FROM categories WHERE id = ${id}`);
  }
  for (const id of creados.colores) {
    await db.execute(sql`DELETE FROM colors WHERE id = ${id}`);
  }
});

/** Los slugs cortos que devuelve el catálogo con estos filtros. */
async function buscar(cambio: Partial<ShopFilters>): Promise<string[]> {
  // Lo que no es un id creado acá pasa tal cual: así se prueba un slug que
  // no existe.
  const aSlugs = (ids: readonly string[] = []) =>
    ids.map((id) => slugDe.get(id) ?? id);
  const filtros: ShopFilters = {
    ...EMPTY_SHOP_FILTERS,
    q: T,
    ...cambio,
    category: aSlugs(cambio.category),
    brand: aSlugs(cambio.brand),
    color: aSlugs(cambio.color),
  };
  const pagina = await readCatalogPageProducts(filtros);
  // El total y la lista tienen que decir lo mismo: son dos consultas
  // distintas con el mismo WHERE, y es exactamente donde se despegan.
  expect(pagina.total).toBe(pagina.products.length);
  return pagina.products.map((p) => p.slug.replace(`${T}-`, "")).sort();
}

describe("multiselección", () => {
  test("sin filtros están los cuatro", async () => {
    expect(await buscar({})).toEqual(["cuatro", "dos", "tres", "uno"]);
  });

  test("una marca sola", async () => {
    expect(await buscar({ brand: [marcaX] })).toEqual(["tres", "uno"]);
  });

  test("dentro del grupo las opciones SE SUMAN", async () => {
    expect(await buscar({ brand: [marcaX, marcaY] })).toEqual([
      "cuatro",
      "dos",
      "tres",
      "uno",
    ]);
  });

  test("entre grupos SE CRUZAN", async () => {
    // Si se sumaran entre grupos serían tres, y el filtro no filtraría nada.
    expect(await buscar({ category: [catA], brand: [marcaY] })).toEqual([
      "dos",
    ]);
  });

  test("dos categorías y una marca", async () => {
    expect(await buscar({ category: [catA, catB], brand: [marcaX] })).toEqual([
      "tres",
      "uno",
    ]);
  });

  test("el color mira las variantes, y no repite el producto", async () => {
    // «tres» tiene rojo y verde: con un JOIN en vez del EXISTS saldría dos
    // veces en la grilla y en el total.
    expect(await buscar({ color: [rojo, verde] })).toEqual([
      "dos",
      "tres",
      "uno",
    ]);
    expect(await buscar({ color: [verde] })).toEqual(["dos", "tres"]);
  });

  test("un slug que no existe no rompe: filtra a cero", async () => {
    expect(await buscar({ brand: [`no-existe-${T}`] })).toEqual([]);
  });
});

describe("rango de precio", () => {
  test("mira el precio FINAL, no el de lista", async () => {
    // «dos» sale 5000 y se vende a 4000. Con tope en 4500 tiene que entrar.
    expect(await buscar({ maxPrice: 4500 })).toEqual(["dos", "uno"]);
  });

  test("los bordes son inclusivos", async () => {
    expect(await buscar({ minPrice: 4000, maxPrice: 4000 })).toEqual(["dos"]);
  });

  test("solo mínimo, solo máximo, y los dos", async () => {
    expect(await buscar({ minPrice: 20000 })).toEqual(["cuatro", "tres"]);
    expect(await buscar({ maxPrice: 1000 })).toEqual(["uno"]);
    expect(await buscar({ minPrice: 4000, maxPrice: 20000 })).toEqual([
      "dos",
      "tres",
    ]);
  });

  test("se combina con los demás filtros", async () => {
    expect(await buscar({ brand: [marcaX], minPrice: 5000 })).toEqual(["tres"]);
  });

  test("un rango sin productos da vacío, no todos", async () => {
    expect(await buscar({ minPrice: 100000 })).toEqual([]);
  });
});

describe("oferta", () => {
  test("solo lo que tiene descuento", async () => {
    expect(await buscar({ onSale: true })).toEqual(["dos"]);
  });
});

/** Va al final y con su propio producto: arriba cambiaría todos los conteos. */
describe("una variante de dos colores", () => {
  let azul: string, amarillo: string;

  beforeAll(async () => {
    [azul, amarillo] = [await unColor("Azul"), await unColor("Amarillo")];
    const id = await unProducto({
      slug: "cinco",
      marca: marcaX,
      categoria: catA,
      precio: "3000.00",
    });
    await db.execute(sql`
      INSERT INTO product_variants (product_id, color_id, secondary_color_id, stock_total)
      VALUES (${id}, ${azul}, ${amarillo}, 5)`);
  });

  test("el filtro la encuentra por el primer color", async () => {
    expect(await buscar({ color: [azul] })).toEqual(["cinco"]);
  });

  test("y también por el segundo", async () => {
    expect(await buscar({ color: [amarillo] })).toEqual(["cinco"]);
  });

  test("la tarjeta recibe un solo punto, con las dos tintas y el nombre compuesto", async () => {
    const pagina = await readCatalogPageProducts({
      ...EMPTY_SHOP_FILTERS,
      q: T,
      color: [slugDe.get(azul)!],
    });
    expect(pagina.products[0].colores).toEqual([
      { nombre: `Azul ${T}/Amarillo ${T}`, hex: "#1c1e21", hex2: "#1c1e21" },
    ]);
  });
});

/**
 * El drawer muestra las 8 primeras opciones de cada grupo, así que el orden
 * decide qué se ve sin abrir «Ver todas».
 *
 * Token propio y no `T`: las búsquedas de arriba cuentan exactamente cuatro.
 */
describe("el orden de las opciones del filtro", () => {
  const T2 = `zzo${randomUUID().slice(0, 8)}`;
  const de = (nombres: { name: string }[]) =>
    nombres.filter((o) => o.name.endsWith(T2)).map((o) => o.name.split(" ")[0]);

  beforeAll(async () => {
    const id = async (
      tabla: "brands" | "categories",
      nombre: string,
      destacada = false,
    ) => {
      const [fila] =
        tabla === "brands"
          ? await db.execute<{ id: string }>(sql`
              INSERT INTO brands (name, slug)
              VALUES (${`${nombre} ${T2}`}, ${slugify(`${nombre}-${T2}`)})
              RETURNING id`)
          : await db.execute<{ id: string }>(sql`
              INSERT INTO categories (name, slug, is_featured)
              VALUES (${`${nombre} ${T2}`}, ${slugify(`${nombre}-${T2}`)}, ${destacada})
              RETURNING id`);
      (tabla === "brands" ? creados.marcas : creados.categorias).push(fila.id);
      return fila.id;
    };
    const color = async (nombre: string) => {
      const [fila] = await db.execute<{ id: string }>(sql`
        INSERT INTO colors (name, slug, hex_code)
        VALUES (${`${nombre} ${T2}`}, ${slugify(`${nombre}-${T2}`)}, '#1c1e21')
        RETURNING id`);
      creados.colores.push(fila.id);
      return fila.id;
    };

    // Por nombre irían al revés: el orden tiene que salir de la cantidad.
    const [pocas, muchas] = [
      await id("brands", "Aaa"),
      await id("brands", "Zzz"),
    ];
    const [destacada, comun, llena] = [
      await id("categories", "Zzz", true),
      await id("categories", "Aaa"),
      await id("categories", "Mmm"),
    ];
    const [claro, oscuro] = [await color("Aaa"), await color("Zzz")];

    const productos: [string, string, string][] = [
      [pocas, destacada, claro],
      [muchas, comun, oscuro],
      [muchas, llena, oscuro],
      [muchas, llena, oscuro],
      [muchas, llena, claro],
    ];
    for (const [i, [marca, categoria, colorId]] of productos.entries()) {
      const [fila] = await db.execute<{ id: string }>(sql`
        INSERT INTO products (name, slug, brand_id, category_id, price)
        VALUES (${`${T2} ${i}`}, ${`${T2}-${i}`}, ${marca}, ${categoria}, '1000.00')
        RETURNING id`);
      creados.productos.push(fila.id);
      await db.execute(sql`
        INSERT INTO product_variants (product_id, color_id, stock_total)
        VALUES (${fila.id}, ${colorId}, 5)`);
    }
  });

  test("las marcas y los colores, de más a menos productos", async () => {
    const { brands, colors } = await readFilterOptions();
    expect(de(brands)).toEqual(["Zzz", "Aaa"]);
    expect(de(colors)).toEqual(["Zzz", "Aaa"]);
  });

  test("las categorías destacadas primero, aunque tengan menos", async () => {
    const { categories } = await readFilterOptions();
    expect(de(categories)).toEqual(["Zzz", "Mmm", "Aaa"]);
  });
});

/**
 * La página de una categoría recorta también lo que ofrece el drawer: una
 * marca sin nada en la categoría, ofrecida ahí, lleva a un vacío.
 */
describe("la página de una categoría", () => {
  // Una categoría propia: las de arriba ganan productos en otros casos.
  let catC: string;

  beforeAll(async () => {
    catC = await unaCategoria("Rubro C");
    // Precio FINAL 3000 y 8000.
    await unProducto({
      slug: "c-uno",
      marca: marcaX,
      categoria: catC,
      precio: "3000.00",
      colores: [rojo],
    });
    await unProducto({
      slug: "c-dos",
      marca: marcaY,
      categoria: catC,
      precio: "9000.00",
      descuento: "1000.00",
    });
  });

  test("muestra solo su categoría, y se cruza con los filtros", async () => {
    const seccion = slugDe.get(catC)!;
    expect(await buscar({ section: seccion })).toEqual(["c-dos", "c-uno"]);
    expect(await buscar({ section: seccion, brand: [marcaX] })).toEqual([
      "c-uno",
    ]);
  });

  test("«sin filtros» es la categoría entera, no la tienda", async () => {
    const pagina = await readCatalogPageProducts({
      ...EMPTY_SHOP_FILTERS,
      section: slugDe.get(catC)!,
    });
    expect(pagina.unfilteredTotal).toBe(2);
  });

  test("marcas, colores y precio salen de su categoría; las categorías, de todas", async () => {
    const { categories, brands, colors, prices } = await readFilterOptions({
      ...EMPTY_SHOP_FILTERS,
      section: slugDe.get(catC)!,
    });

    const nuestros = (o: { slug: string }[]) =>
      o.filter((x) => x.slug.endsWith(T)).map((x) => x.slug);
    expect(nuestros(brands).sort()).toEqual(
      [slugDe.get(marcaX), slugDe.get(marcaY)].sort(),
    );
    // Solo rojo: el verde está en otras categorías, no en esta.
    expect(nuestros(colors)).toEqual([slugDe.get(rojo)]);
    expect(prices).toEqual({ min: 3000, max: 8000 });

    // Todas siguen: en la página se pueden sumar otras.
    expect(nuestros(categories)).toEqual(
      expect.arrayContaining([
        slugDe.get(catA),
        slugDe.get(catB),
        slugDe.get(catC),
      ]),
    );
  });
});

/**
 * Cada grupo se calcula con los filtros de los otros. Los productos de arriba:
 *
 *   A: uno (X, rojo, 1000) · dos (Y, verde, 4000) · cinco (X, azul/amarillo, 3000)
 *   B: tres (X, rojo y verde, 20000) · cuatro (Y, sin variantes, 50000)
 *   C: c-uno (X, rojo, 3000) · c-dos (Y, sin variantes, 8000)
 */
describe("las opciones se ajustan a lo elegido", () => {
  // Un id creado acá, o un slug tal cual: el azul y la categoría C se
  // crearon en otros bloques y se nombran por slug.
  const aSlug = (x: string) => slugDe.get(x) ?? x;
  const opciones = (cambio: Partial<ShopFilters>) =>
    readFilterOptions({
      ...EMPTY_SHOP_FILTERS,
      q: T,
      ...cambio,
      category: (cambio.category ?? []).map(aSlug),
      brand: (cambio.brand ?? []).map(aSlug),
      color: (cambio.color ?? []).map(aSlug),
    });
  const slugs = (o: { slug: string }[]) => o.map((x) => x.slug).sort();
  const de = (...ids: string[]) => ids.map(aSlug).sort();
  const cuantos = (o: { slug: string; count: number }[], id: string) =>
    o.find((x) => x.slug === aSlug(id))?.count;

  test("con una categoría, marcas, colores y precio salen de ella", async () => {
    const r = await opciones({ category: [catB] });
    expect(slugs(r.brands)).toEqual(de(marcaX, marcaY));
    expect(slugs(r.colors)).toEqual(de(rojo, verde));
    expect(r.prices).toEqual({ min: 20000, max: 50000 });
  });

  test("el grupo propio no se recorta: las otras categorías se pueden sumar", async () => {
    const r = await opciones({ category: [catB] });
    expect(slugs(r.categories)).toEqual(de(catA, catB, slug("Rubro C")));
  });

  test("con una marca, solo las categorías y colores que tiene", async () => {
    const r = await opciones({ brand: [marcaY] });
    expect(slugs(r.colors)).toEqual(de(verde));
    expect(cuantos(r.categories, catA)).toBe(1);
  });

  test("con un color, solo las categorías que lo tienen", async () => {
    const r = await opciones({ color: [slug("Azul")] });
    expect(slugs(r.categories)).toEqual(de(catA));
  });

  test("las ofertas se cuentan con los demás filtros", async () => {
    // Las únicas en oferta son «dos» y «c-dos», las dos de Y.
    expect((await opciones({ brand: [marcaX] })).onSaleCount).toBe(0);
    expect((await opciones({ brand: [marcaY] })).onSaleCount).toBe(2);
    expect(
      (await opciones({ brand: [marcaY], category: [catA] })).onSaleCount,
    ).toBe(1);
  });

  test("lo elegido sigue aunque quede en cero, para poder sacarlo", async () => {
    // Ningún producto de Y es rojo.
    const r = await opciones({ brand: [marcaY], color: [rojo] });
    expect(cuantos(r.brands, marcaY)).toBe(0);
    expect(cuantos(r.colors, rojo)).toBe(0);
    expect(cuantos(r.brands, marcaX)).toBeGreaterThan(0);
  });
});

/**
 * Nombres de verdad, porque se prueba el parecido entre palabras. Marca con
 * token propio y no `T`, para no aparecer en las búsquedas de arriba; cada
 * búsqueda filtra por ella porque la base local tiene catálogo sembrado.
 */
describe("la búsqueda tolera errores de tipeo", () => {
  const T3 = `zzb${randomUUID().slice(0, 8)}`;
  let marca: string;

  async function unoReal(nombre: string): Promise<void> {
    const [fila] = await db.execute<{ id: string }>(sql`
      INSERT INTO products (name, slug, brand_id, category_id, price)
      VALUES (${nombre}, ${slugify(`${nombre}-${T3}`)}, ${marca}, ${catA},
              '1000.00')
      RETURNING id`);
    creados.productos.push(fila.id);
  }

  beforeAll(async () => {
    const [fila] = await db.execute<{ id: string }>(sql`
      INSERT INTO brands (name, slug)
      VALUES (${`Logitech ${T3}`}, ${slugify(`logitech-${T3}`)})
      RETURNING id`);
    marca = fila.id;
    creados.marcas.push(marca);
    slugDe.set(marca, slugify(`logitech-${T3}`));

    for (const nombre of [
      "Adaptador USB-C a HDMI",
      "Adaptador Jack 3,5 a USB",
      "Teclado Mecánico K120",
      "Teclado MX Keys",
      "Silla Gamer Titán",
      "Alfombrilla XL con Bordes",
    ]) {
      await unoReal(nombre);
    }
  });

  async function nombres(q: string): Promise<string[]> {
    const pagina = await readCatalogPageProducts({
      ...EMPTY_SHOP_FILTERS,
      q,
      brand: [slugDe.get(marca)!],
    });
    return pagina.products.map((p) => p.nombre);
  }

  test("«adactador» encuentra los adaptadores", async () => {
    expect((await nombres("adactador")).sort()).toEqual([
      "Adaptador Jack 3,5 a USB",
      "Adaptador USB-C a HDMI",
    ]);
  });

  test("«lojitech» encuentra la marca", async () => {
    expect(await nombres("lojitech")).toHaveLength(6);
  });

  test("el plural encuentra el singular", async () => {
    expect((await nombres("teclados")).sort()).toEqual([
      "Teclado MX Keys",
      "Teclado Mecánico K120",
    ]);
  });

  test("una palabra bien escrita no trae lo que solo la contiene a medias", async () => {
    // «silla» está adentro de «Alfombrilla», y un parecido por tramos la
    // traería: por eso `strict_word_similarity`.
    expect(await nombres("silla")).toEqual(["Silla Gamer Titán"]);
  });

  test("lo que contiene el término va antes que lo que solo se le parece", async () => {
    expect(await nombres("teclado mecanico")).toEqual([
      "Teclado Mecánico K120",
      "Teclado MX Keys",
    ]);
  });

  test("con un error, primero lo que más se parece", async () => {
    expect((await nombres("tecaldo mecanico"))[0]).toBe(
      "Teclado Mecánico K120",
    );
  });
});
