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
 * por slug: `search` traduce, como lo haría la URL.
 */
const slugOf = new Map<string, string>();
const slug = (name: string) => slugify(`${name}-${T}`);

const created = {
  products: [] as string[],
  brands: [] as string[],
  categories: [] as string[],
  colors: [] as string[],
};

async function createBrand(name: string): Promise<string> {
  const [row] = await db.execute<{ id: string }>(sql`
    INSERT INTO brands (name, slug)
    VALUES (${`${name} ${T}`}, ${slug(name)})
    RETURNING id`);
  created.brands.push(row.id);
  slugOf.set(row.id, slug(name));
  return row.id;
}

async function createCategory(name: string): Promise<string> {
  const [row] = await db.execute<{ id: string }>(sql`
    INSERT INTO categories (name, slug)
    VALUES (${`${name} ${T}`}, ${slug(name)})
    RETURNING id`);
  created.categories.push(row.id);
  slugOf.set(row.id, slug(name));
  return row.id;
}

/** El nombre lleva sufijo: `colors_name_key` es único por `lower(name)`. */
async function createColor(name: string): Promise<string> {
  const [row] = await db.execute<{ id: string }>(sql`
    INSERT INTO colors (name, slug, hex_code)
    VALUES (${`${name} ${T}`}, ${slug(name)}, '#1c1e21')
    RETURNING id`);
  created.colors.push(row.id);
  slugOf.set(row.id, slug(name));
  return row.id;
}

async function createProduct(p: {
  slug: string;
  brand: string;
  category: string;
  price: string;
  discount?: string;
  colors?: string[];
}): Promise<string> {
  const [row] = await db.execute<{ id: string }>(sql`
    INSERT INTO products (name, slug, brand_id, category_id, price, discount)
    VALUES (${`${T} ${p.slug}`}, ${`${T}-${p.slug}`},
            ${p.brand}, ${p.category}, ${p.price}, ${p.discount ?? "0.00"})
    RETURNING id`);
  created.products.push(row.id);

  for (const colorId of p.colors ?? []) {
    await db.execute(sql`
      INSERT INTO product_variants (product_id, color_id, stock_total)
      VALUES (${row.id}, ${colorId}, 5)`);
  }

  return row.id;
}

let catA: string, catB: string;
let brandX: string, brandY: string;
let red: string, green: string;

beforeAll(async () => {
  [catA, catB] = [
    await createCategory("Rubro A"),
    await createCategory("Rubro B"),
  ];
  [brandX, brandY] = [
    await createBrand("Marca X"),
    await createBrand("Marca Y"),
  ];
  [red, green] = [await createColor("Rojo"), await createColor("Verde")];

  // Precio FINAL: 1000, 4000, 20000 y 50000. El segundo es el que separa
  // «precio» de «precio final»: sale 5000 y se vende a 4000.
  await createProduct({
    slug: "uno",
    brand: brandX,
    category: catA,
    price: "1000.00",
    colors: [red],
  });
  await createProduct({
    slug: "dos",
    brand: brandY,
    category: catA,
    price: "5000.00",
    discount: "1000.00",
    colors: [green],
  });
  await createProduct({
    slug: "tres",
    brand: brandX,
    category: catB,
    price: "20000.00",
    colors: [red, green],
  });
  await createProduct({
    slug: "cuatro",
    brand: brandY,
    category: catB,
    price: "50000.00",
  });
});

afterAll(async () => {
  for (const id of created.products) {
    await db.execute(sql`DELETE FROM products WHERE id = ${id}`);
  }
  for (const id of created.brands) {
    await db.execute(sql`DELETE FROM brands WHERE id = ${id}`);
  }
  for (const id of created.categories) {
    await db.execute(sql`DELETE FROM categories WHERE id = ${id}`);
  }
  for (const id of created.colors) {
    await db.execute(sql`DELETE FROM colors WHERE id = ${id}`);
  }
});

/** Los slugs cortos que devuelve el catálogo con estos filtros. */
async function search(change: Partial<ShopFilters>): Promise<string[]> {
  // Lo que no es un id creado acá pasa tal cual: así se prueba un slug que
  // no existe.
  const toSlugs = (ids: readonly string[] = []) =>
    ids.map((id) => slugOf.get(id) ?? id);
  const filters: ShopFilters = {
    ...EMPTY_SHOP_FILTERS,
    q: T,
    ...change,
    category: toSlugs(change.category),
    brand: toSlugs(change.brand),
    color: toSlugs(change.color),
  };
  const pageResult = await readCatalogPageProducts(filters);
  // El total y la lista tienen que decir lo mismo: son dos consultas
  // distintas con el mismo WHERE, y es exactamente donde se despegan.
  expect(pageResult.total).toBe(pageResult.products.length);
  return pageResult.products.map((p) => p.slug.replace(`${T}-`, "")).sort();
}

describe("multiselección", () => {
  test("sin filtros están los cuatro", async () => {
    expect(await search({})).toEqual(["cuatro", "dos", "tres", "uno"]);
  });

  test("una marca sola", async () => {
    expect(await search({ brand: [brandX] })).toEqual(["tres", "uno"]);
  });

  test("dentro del grupo las opciones SE SUMAN", async () => {
    expect(await search({ brand: [brandX, brandY] })).toEqual([
      "cuatro",
      "dos",
      "tres",
      "uno",
    ]);
  });

  test("entre grupos SE CRUZAN", async () => {
    // Si se sumaran entre grupos serían tres, y el filtro no filtraría nada.
    expect(await search({ category: [catA], brand: [brandY] })).toEqual([
      "dos",
    ]);
  });

  test("dos categorías y una marca", async () => {
    expect(await search({ category: [catA, catB], brand: [brandX] })).toEqual([
      "tres",
      "uno",
    ]);
  });

  test("el color mira las variantes, y no repite el producto", async () => {
    // «tres» tiene rojo y verde: con un JOIN en vez del EXISTS saldría dos
    // veces en la grilla y en el total.
    expect(await search({ color: [red, green] })).toEqual([
      "dos",
      "tres",
      "uno",
    ]);
    expect(await search({ color: [green] })).toEqual(["dos", "tres"]);
  });

  test("un slug que no existe no rompe: filtra a cero", async () => {
    expect(await search({ brand: [`no-existe-${T}`] })).toEqual([]);
  });
});

describe("rango de precio", () => {
  test("mira el precio FINAL, no el de lista", async () => {
    // «dos» sale 5000 y se vende a 4000. Con tope en 4500 tiene que entrar.
    expect(await search({ maxPrice: 4500 })).toEqual(["dos", "uno"]);
  });

  test("los bordes son inclusivos", async () => {
    expect(await search({ minPrice: 4000, maxPrice: 4000 })).toEqual(["dos"]);
  });

  test("solo mínimo, solo máximo, y los dos", async () => {
    expect(await search({ minPrice: 20000 })).toEqual(["cuatro", "tres"]);
    expect(await search({ maxPrice: 1000 })).toEqual(["uno"]);
    expect(await search({ minPrice: 4000, maxPrice: 20000 })).toEqual([
      "dos",
      "tres",
    ]);
  });

  test("se combina con los demás filtros", async () => {
    expect(await search({ brand: [brandX], minPrice: 5000 })).toEqual(["tres"]);
  });

  test("un rango sin productos da vacío, no todos", async () => {
    expect(await search({ minPrice: 100000 })).toEqual([]);
  });
});

describe("oferta", () => {
  test("solo lo que tiene descuento", async () => {
    expect(await search({ onSale: true })).toEqual(["dos"]);
  });
});

/** Va al final y con su propio producto: arriba cambiaría todos los conteos. */
describe("una variante de dos colores", () => {
  let blue: string, yellow: string;

  beforeAll(async () => {
    [blue, yellow] = [await createColor("Azul"), await createColor("Amarillo")];
    const id = await createProduct({
      slug: "cinco",
      brand: brandX,
      category: catA,
      price: "3000.00",
    });
    await db.execute(sql`
      INSERT INTO product_variants (product_id, color_id, secondary_color_id, stock_total)
      VALUES (${id}, ${blue}, ${yellow}, 5)`);
  });

  test("el filtro la encuentra por el primer color", async () => {
    expect(await search({ color: [blue] })).toEqual(["cinco"]);
  });

  test("y también por el segundo", async () => {
    expect(await search({ color: [yellow] })).toEqual(["cinco"]);
  });

  test("la tarjeta recibe un solo punto, con las dos tintas y el nombre compuesto", async () => {
    const pageResult = await readCatalogPageProducts({
      ...EMPTY_SHOP_FILTERS,
      q: T,
      color: [slugOf.get(blue)!],
    });
    expect(pageResult.products[0].colors).toEqual([
      { name: `Azul ${T}/Amarillo ${T}`, hex: "#1c1e21", hex2: "#1c1e21" },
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
  const firstWords = (names: { name: string }[]) =>
    names.filter((o) => o.name.endsWith(T2)).map((o) => o.name.split(" ")[0]);

  beforeAll(async () => {
    const id = async (
      table: "brands" | "categories",
      name: string,
      featured = false,
    ) => {
      const [row] =
        table === "brands"
          ? await db.execute<{ id: string }>(sql`
              INSERT INTO brands (name, slug)
              VALUES (${`${name} ${T2}`}, ${slugify(`${name}-${T2}`)})
              RETURNING id`)
          : await db.execute<{ id: string }>(sql`
              INSERT INTO categories (name, slug, is_featured)
              VALUES (${`${name} ${T2}`}, ${slugify(`${name}-${T2}`)}, ${featured})
              RETURNING id`);
      (table === "brands" ? created.brands : created.categories).push(row.id);
      return row.id;
    };
    const color = async (name: string) => {
      const [row] = await db.execute<{ id: string }>(sql`
        INSERT INTO colors (name, slug, hex_code)
        VALUES (${`${name} ${T2}`}, ${slugify(`${name}-${T2}`)}, '#1c1e21')
        RETURNING id`);
      created.colors.push(row.id);
      return row.id;
    };

    // Por nombre irían al revés: el orden tiene que salir de la cantidad.
    const [few, many] = [await id("brands", "Aaa"), await id("brands", "Zzz")];
    const [featured, regular, full] = [
      await id("categories", "Zzz", true),
      await id("categories", "Aaa"),
      await id("categories", "Mmm"),
    ];
    const [light, dark] = [await color("Aaa"), await color("Zzz")];

    const products: [string, string, string][] = [
      [few, featured, light],
      [many, regular, dark],
      [many, full, dark],
      [many, full, dark],
      [many, full, light],
    ];
    for (const [i, [brand, category, colorId]] of products.entries()) {
      const [row] = await db.execute<{ id: string }>(sql`
        INSERT INTO products (name, slug, brand_id, category_id, price)
        VALUES (${`${T2} ${i}`}, ${`${T2}-${i}`}, ${brand}, ${category}, '1000.00')
        RETURNING id`);
      created.products.push(row.id);
      await db.execute(sql`
        INSERT INTO product_variants (product_id, color_id, stock_total)
        VALUES (${row.id}, ${colorId}, 5)`);
    }
  });

  test("las marcas y los colores, de más a menos productos", async () => {
    const { brands, colors } = await readFilterOptions();
    expect(firstWords(brands)).toEqual(["Zzz", "Aaa"]);
    expect(firstWords(colors)).toEqual(["Zzz", "Aaa"]);
  });

  test("las categorías destacadas primero, aunque tengan menos", async () => {
    const { categories } = await readFilterOptions();
    expect(firstWords(categories)).toEqual(["Zzz", "Mmm", "Aaa"]);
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
    catC = await createCategory("Rubro C");
    // Precio FINAL 3000 y 8000.
    await createProduct({
      slug: "c-uno",
      brand: brandX,
      category: catC,
      price: "3000.00",
      colors: [red],
    });
    await createProduct({
      slug: "c-dos",
      brand: brandY,
      category: catC,
      price: "9000.00",
      discount: "1000.00",
    });
  });

  test("muestra solo su categoría, y se cruza con los filtros", async () => {
    const section = slugOf.get(catC)!;
    expect(await search({ section })).toEqual(["c-dos", "c-uno"]);
    expect(await search({ section, brand: [brandX] })).toEqual(["c-uno"]);
  });

  test("«sin filtros» es la categoría entera, no la tienda", async () => {
    const pageResult = await readCatalogPageProducts({
      ...EMPTY_SHOP_FILTERS,
      section: slugOf.get(catC)!,
    });
    expect(pageResult.unfilteredTotal).toBe(2);
  });

  test("marcas, colores y precio salen de su categoría; las categorías, de todas", async () => {
    const { categories, brands, colors, prices } = await readFilterOptions({
      ...EMPTY_SHOP_FILTERS,
      section: slugOf.get(catC)!,
    });

    const ours = (o: { slug: string }[]) =>
      o.filter((x) => x.slug.endsWith(T)).map((x) => x.slug);
    expect(ours(brands).sort()).toEqual(
      [slugOf.get(brandX), slugOf.get(brandY)].sort(),
    );
    // Solo rojo: el verde está en otras categorías, no en esta.
    expect(ours(colors)).toEqual([slugOf.get(red)]);
    expect(prices).toEqual({ min: 3000, max: 8000 });

    // Todas siguen: en la página se pueden sumar otras.
    expect(ours(categories)).toEqual(
      expect.arrayContaining([
        slugOf.get(catA),
        slugOf.get(catB),
        slugOf.get(catC),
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
  const toSlug = (x: string) => slugOf.get(x) ?? x;
  const options = (change: Partial<ShopFilters>) =>
    readFilterOptions({
      ...EMPTY_SHOP_FILTERS,
      q: T,
      ...change,
      category: (change.category ?? []).map(toSlug),
      brand: (change.brand ?? []).map(toSlug),
      color: (change.color ?? []).map(toSlug),
    });
  const slugs = (o: { slug: string }[]) => o.map((x) => x.slug).sort();
  const slugsOf = (...ids: string[]) => ids.map(toSlug).sort();
  const countOf = (o: { slug: string; count: number }[], id: string) =>
    o.find((x) => x.slug === toSlug(id))?.count;

  test("con una categoría, marcas, colores y precio salen de ella", async () => {
    const r = await options({ category: [catB] });
    expect(slugs(r.brands)).toEqual(slugsOf(brandX, brandY));
    expect(slugs(r.colors)).toEqual(slugsOf(red, green));
    expect(r.prices).toEqual({ min: 20000, max: 50000 });
  });

  test("el grupo propio no se recorta: las otras categorías se pueden sumar", async () => {
    const r = await options({ category: [catB] });
    expect(slugs(r.categories)).toEqual(slugsOf(catA, catB, slug("Rubro C")));
  });

  test("con una marca, solo las categorías y colores que tiene", async () => {
    const r = await options({ brand: [brandY] });
    expect(slugs(r.colors)).toEqual(slugsOf(green));
    expect(countOf(r.categories, catA)).toBe(1);
  });

  test("con un color, solo las categorías que lo tienen", async () => {
    const r = await options({ color: [slug("Azul")] });
    expect(slugs(r.categories)).toEqual(slugsOf(catA));
  });

  test("las ofertas se cuentan con los demás filtros", async () => {
    // Las únicas en oferta son «dos» y «c-dos», las dos de Y.
    expect((await options({ brand: [brandX] })).onSaleCount).toBe(0);
    expect((await options({ brand: [brandY] })).onSaleCount).toBe(2);
    expect(
      (await options({ brand: [brandY], category: [catA] })).onSaleCount,
    ).toBe(1);
  });

  test("lo elegido sigue aunque quede en cero, para poder sacarlo", async () => {
    // Ningún producto de Y es rojo.
    const r = await options({ brand: [brandY], color: [red] });
    expect(countOf(r.brands, brandY)).toBe(0);
    expect(countOf(r.colors, red)).toBe(0);
    expect(countOf(r.brands, brandX)).toBeGreaterThan(0);
  });
});

/**
 * Nombres de verdad, porque se prueba el parecido entre palabras. Marca con
 * token propio y no `T`, para no aparecer en las búsquedas de arriba; cada
 * búsqueda filtra por ella porque la base local tiene catálogo sembrado.
 */
describe("la búsqueda tolera errores de tipeo", () => {
  const T3 = `zzb${randomUUID().slice(0, 8)}`;
  let brand: string;

  async function createRealOne(name: string): Promise<void> {
    const [row] = await db.execute<{ id: string }>(sql`
      INSERT INTO products (name, slug, brand_id, category_id, price)
      VALUES (${name}, ${slugify(`${name}-${T3}`)}, ${brand}, ${catA},
              '1000.00')
      RETURNING id`);
    created.products.push(row.id);
  }

  beforeAll(async () => {
    const [row] = await db.execute<{ id: string }>(sql`
      INSERT INTO brands (name, slug)
      VALUES (${`Logitech ${T3}`}, ${slugify(`logitech-${T3}`)})
      RETURNING id`);
    brand = row.id;
    created.brands.push(brand);
    slugOf.set(brand, slugify(`logitech-${T3}`));

    for (const name of [
      "Adaptador USB-C a HDMI",
      "Adaptador Jack 3,5 a USB",
      "Teclado Mecánico K120",
      "Teclado MX Keys",
      "Silla Gamer Titán",
      "Alfombrilla XL con Bordes",
    ]) {
      await createRealOne(name);
    }
  });

  async function names(q: string): Promise<string[]> {
    const pageResult = await readCatalogPageProducts({
      ...EMPTY_SHOP_FILTERS,
      q,
      brand: [slugOf.get(brand)!],
    });
    return pageResult.products.map((p) => p.name);
  }

  test("«adactador» encuentra los adaptadores", async () => {
    expect((await names("adactador")).sort()).toEqual([
      "Adaptador Jack 3,5 a USB",
      "Adaptador USB-C a HDMI",
    ]);
  });

  test("«lojitech» encuentra la marca", async () => {
    expect(await names("lojitech")).toHaveLength(6);
  });

  test("el plural encuentra el singular", async () => {
    expect((await names("teclados")).sort()).toEqual([
      "Teclado MX Keys",
      "Teclado Mecánico K120",
    ]);
  });

  test("una palabra bien escrita no trae lo que solo la contiene a medias", async () => {
    // «silla» está adentro de «Alfombrilla», y un parecido por tramos la
    // traería: por eso `strict_word_similarity`.
    expect(await names("silla")).toEqual(["Silla Gamer Titán"]);
  });

  test("lo que contiene el término va antes que lo que solo se le parece", async () => {
    expect(await names("teclado mecanico")).toEqual([
      "Teclado Mecánico K120",
      "Teclado MX Keys",
    ]);
  });

  test("con un error, primero lo que más se parece", async () => {
    expect((await names("tecaldo mecanico"))[0]).toBe("Teclado Mecánico K120");
  });
});

describe("la relevancia mira dónde aparece el término", () => {
  const T4 = `zzr${randomUUID().slice(0, 8)}`;
  let brand: string;
  let other: string;
  let headphones: string;

  async function createOne(
    name: string,
    o: {
      brand?: string;
      category?: string;
      description?: string;
      featured?: boolean;
    } = {},
  ): Promise<void> {
    const [row] = await db.execute<{ id: string }>(sql`
      INSERT INTO products (name, slug, description, brand_id, category_id,
                            price, is_featured)
      VALUES (${name}, ${slugify(`${name}-${T4}`)}, ${o.description ?? ""},
              ${o.brand ?? brand}, ${o.category ?? catA}, '1000.00',
              ${o.featured ?? false})
      RETURNING id`);
    created.products.push(row.id);
  }

  beforeAll(async () => {
    const [b] = await db.execute<{ id: string }>(sql`
      INSERT INTO brands (name, slug)
      VALUES (${`Marca ${T4}`}, ${slugify(`marca-${T4}`)})
      RETURNING id`);
    brand = b.id;
    created.brands.push(brand);
    slugOf.set(brand, slugify(`marca-${T4}`));

    const [o] = await db.execute<{ id: string }>(sql`
      INSERT INTO brands (name, slug)
      VALUES (${`Otra ${T4}`}, ${slugify(`otra-${T4}`)})
      RETURNING id`);
    other = o.id;
    created.brands.push(other);
    slugOf.set(other, slugify(`otra-${T4}`));

    const [c] = await db.execute<{ id: string }>(sql`
      INSERT INTO categories (name, slug)
      VALUES (${`Auriculares ${T4}`}, ${slugify(`auriculares-${T4}`)})
      RETURNING id`);
    headphones = c.id;
    created.categories.push(headphones);

    // Destacado y con «A» al principio: hoy gana por las dos cosas.
    await createOne("Adaptador Jack 3,5 mm", {
      description: "Para conectar los auriculares al celular.",
      featured: true,
    });
    await createOne("Combo Gamer con Auriculares");
    await createOne("Auriculares Bluetooth");
    // En singular: buscar «auriculares» no lo contiene, solo se le parece.
    await createOne("Auricular Gamer Z");
    // Un accesorio de otra marca que nombra la primera.
    await createOne(`Funda para Marca ${T4}`, {
      brand: other,
      description: `Compatible con Marca ${T4} WH-1000.`,
    });
    await createOne("WH-1000", { category: headphones });
    await createOne("Teclado Mecánico");
  });

  async function names(
    q: string,
    sort: ShopFilters["sort"] = "relevancia",
  ): Promise<string[]> {
    const pageResult = await readCatalogPageProducts({
      ...EMPTY_SHOP_FILTERS,
      q,
      sort,
      brand: [slugOf.get(brand)!, slugOf.get(other)!],
    });
    return pageResult.products.map((p) => p.name);
  }

  test("primero el nombre, después la categoría y al final la descripción", async () => {
    expect(await names("auricular")).toEqual([
      "Auricular Gamer Z",
      "Auriculares Bluetooth",
      "Combo Gamer con Auriculares",
      "WH-1000",
      "Adaptador Jack 3,5 mm",
    ]);
  });

  test("el nombre de la categoría encuentra sus productos, sin acentos", async () => {
    expect(await names("AURÍCULARES")).toContain("WH-1000");
  });

  test("el plural pone lo que se le parece antes que la descripción", async () => {
    expect(await names("auriculares")).toEqual([
      "Auriculares Bluetooth",
      "Combo Gamer con Auriculares",
      "WH-1000",
      "Auricular Gamer Z",
      "Adaptador Jack 3,5 mm",
    ]);
  });

  test("buscar la marca pone sus productos antes que los accesorios de otras", async () => {
    const found = await names(`marca ${T4}`);
    expect(found).toHaveLength(7);
    expect(found.at(-1)).toBe(`Funda para Marca ${T4}`);
  });

  test("marca y nombre juntos encuentran el producto antes que su descripción en otro", async () => {
    expect((await names(`marca ${T4} wh-1000`))[0]).toBe("WH-1000");
  });

  test("otro orden elegido se respeta", async () => {
    expect(await names("auricular", "nombre")).toEqual([
      "Adaptador Jack 3,5 mm",
      "Auricular Gamer Z",
      "Auriculares Bluetooth",
      "Combo Gamer con Auriculares",
      "WH-1000",
    ]);
  });
});
