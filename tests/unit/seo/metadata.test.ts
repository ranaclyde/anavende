import { describe, expect, test } from "vitest";

import {
  serializeJsonLd,
  breadcrumbsJsonLd,
  organizationJsonLd,
  productJsonLd,
  websiteJsonLd,
} from "@/lib/structured-data";
import { metaDescription, absoluteUrl } from "@/lib/seo";
import {
  isCatalogIndexable,
  EMPTY_SHOP_FILTERS,
  categoryUrl,
  shopUrl,
  type ShopFilters,
} from "@/modules/catalog/products/shop-filters";
import type { ProductDetail } from "@/modules/catalog/products/product-detail";

/**
 * RNF-04. Todo lo de este archivo falla en silencio: un `canonical` de más, un
 * `noindex` donde no va o un JSON-LD mal armado no se ven mirando el sitio.
 */

function createProductDetail(
  changes: Partial<ProductDetail> = {},
): ProductDetail {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    slug: "teclado-mecanico",
    name: "Teclado mecánico",
    description: "Un **teclado** mecánico.",
    descriptionText: "Un teclado mecánico.",
    brand: "Logitech",
    sku: null,
    category: "Teclados",
    categorySlug: "teclados",
    price: "50000.00",
    discount: "5000.00",
    finalPrice: "45000.00",
    variants: [
      {
        id: "33333333-3333-4333-8333-333333333333",
        colorSlug: "negro",
        colorName: "Negro",
        colorHex: "#000000",
        colorHex2: null,
        available: 3,
        images: [],
      },
    ],
    ...changes,
  };
}

describe("metaDescription", () => {
  test("aplasta los saltos de línea y los espacios repetidos", () => {
    // Así llega una descripción escrita en el panel; en un `<meta>` un
    // renglón es un espacio.
    expect(metaDescription("Un  teclado\n\n  mecánico ")).toBe(
      "Un teclado mecánico",
    );
  });

  test("lo que entra no se toca", () => {
    const short = "Teclado mecánico de Logitech.";
    expect(metaDescription(short)).toBe(short);
  });

  test("corta donde termina una palabra, no a los 155 exactos", () => {
    const contentLength = `${"palabra ".repeat(30)}final`;
    const summary = metaDescription(contentLength);

    expect(summary.length).toBeLessThanOrEqual(155);
    expect(summary.endsWith("…")).toBe(true);
    // Con un corte a secas terminaría en «palab…».
    expect(summary).toMatch(/palabra…$/);
  });

  test("no deja el signo de puntuación pegado a los puntos suspensivos", () => {
    const text = `${"palabra ".repeat(18)}fin, y algo más largo todavía acá`;
    expect(metaDescription(text, 40)).not.toMatch(/[,\s]…$/);
  });

  test("una palabra sola larguísima se corta igual", () => {
    // Sin espacios, el corte por palabra no encuentra dónde cortar.
    const summary = metaDescription("a".repeat(400));
    expect(summary.length).toBeLessThanOrEqual(155);
  });

  test("el vacío sigue vacío, para que el respaldo pueda elegirse con `||`", () => {
    expect(metaDescription("   \n  ")).toBe("");
  });
});

describe("absoluteUrl", () => {
  test("no duplica ni se come la barra", () => {
    expect(absoluteUrl("/productos")).toMatch(/^https?:\/\/[^/]+\/productos$/);
    expect(absoluteUrl("productos")).toBe(absoluteUrl("/productos"));
  });
});

describe("isCatalogIndexable", () => {
  const withFilters = (changes: Partial<ShopFilters>): ShopFilters => ({
    ...EMPTY_SHOP_FILTERS,
    ...changes,
  });

  test("el catálogo sin tocar sí", () => {
    expect(isCatalogIndexable(EMPTY_SHOP_FILTERS)).toBe(true);
  });

  test("la página 3 también: es contenido que no está en ninguna otra parte", () => {
    expect(isCatalogIndexable(withFilters({ page: 3 }))).toBe(true);
  });

  test("una búsqueda no", () => {
    expect(isCatalogIndexable(withFilters({ q: "teclado" }))).toBe(false);
  });

  test("ningún filtro puesto, ni el que no se ve en los chips", () => {
    expect(isCatalogIndexable(withFilters({ category: ["x"] }))).toBe(false);
    expect(isCatalogIndexable(withFilters({ brand: ["x"] }))).toBe(false);
    expect(isCatalogIndexable(withFilters({ color: ["x"] }))).toBe(false);
    expect(isCatalogIndexable(withFilters({ onSale: true }))).toBe(false);
    expect(isCatalogIndexable(withFilters({ minPrice: 1000 }))).toBe(false);
    expect(isCatalogIndexable(withFilters({ maxPrice: 1000 }))).toBe(false);
  });

  test("otro orden tampoco: son los mismos productos dados vuelta", () => {
    expect(isCatalogIndexable(withFilters({ sort: "precio-asc" }))).toBe(false);
  });

  // La categoría de la página no es un filtro.
  test("la página de una categoría sin filtrar sí; con un filtro, no", () => {
    expect(isCatalogIndexable(withFilters({ section: "teclados" }))).toBe(true);
    expect(
      isCatalogIndexable(withFilters({ section: "teclados", page: 2 })),
    ).toBe(true);
    expect(
      isCatalogIndexable(
        withFilters({ section: "teclados", brand: ["logitech"] }),
      ),
    ).toBe(false);
  });
});

describe("datos estructurados del producto", () => {
  test("el precio es el FINAL y viaja como lo guarda la base", () => {
    const data = productJsonLd(createProductDetail(), []) as {
      offers: { price: string; priceCurrency: string };
    };

    // Sin separador de miles, sin símbolo y con los dos decimales: es lo que
    // pide schema.org y lo que ya tiene la columna.
    expect(data.offers.price).toBe("45000.00");
    expect(data.offers.priceCurrency).toBe("ARS");
  });

  test("con stock en algún color está disponible", () => {
    const data = productJsonLd(createProductDetail(), []) as {
      offers: { availability: string };
    };
    expect(data.offers.availability).toBe("https://schema.org/InStock");
  });

  test("el stock NEGATIVO es «no hay», no «hay»", () => {
    // RF-24: el disponible puede quedar negativo. Con una suma mirada como
    // `>= 0` esto diría que está disponible.
    const productDetail = createProductDetail();
    const data = productJsonLd(
      {
        ...productDetail,
        variants: [{ ...productDetail.variants[0], available: -2 }],
      },
      [],
    ) as { offers: { availability: string } };

    expect(data.offers.availability).toBe("https://schema.org/OutOfStock");
  });

  test("un color agotado no tapa al que tiene stock", () => {
    const productDetail = createProductDetail();
    const data = productJsonLd(
      {
        ...productDetail,
        variants: [
          { ...productDetail.variants[0], available: 0 },
          { ...productDetail.variants[0], id: "otra", available: 4 },
        ],
      },
      [],
    ) as { offers: { availability: string } };

    expect(data.offers.availability).toBe("https://schema.org/InStock");
  });

  test("sin fotos no se declara la clave `image`", () => {
    // Un `image: []` es peor que no decir nada: declara que no tiene ninguna.
    expect(productJsonLd(createProductDetail(), [])).not.toHaveProperty(
      "image",
    );
  });

  test("sin descripción no se declara la clave `description`", () => {
    const data = productJsonLd(
      createProductDetail({ descriptionText: "  " }),
      [],
    );
    expect(data).not.toHaveProperty("description");
  });
});

describe("breadcrumbsJsonLd", () => {
  test("son las tres de la pantalla, en orden y numeradas desde 1", () => {
    const data = breadcrumbsJsonLd(createProductDetail()) as {
      itemListElement: { position: number; name: string; item: string }[];
    };

    expect(data.itemListElement.map((p) => p.name)).toEqual([
      "Productos",
      "Teclados",
      "Teclado mecánico",
    ]);
    expect(data.itemListElement.map((p) => p.position)).toEqual([1, 2, 3]);
  });

  test("la categoría apunta a la MISMA dirección que el enlace de la miga", () => {
    const productDetail = createProductDetail();
    const data = breadcrumbsJsonLd(productDetail) as {
      itemListElement: { item: string }[];
    };

    expect(data.itemListElement[1].item).toBe(
      absoluteUrl(categoryUrl(productDetail.categorySlug)),
    );
  });
});

describe("datos estructurados del sitio", () => {
  test("el buscador apunta a la búsqueda de verdad, con su parámetro", () => {
    const data = websiteJsonLd() as {
      potentialAction: { target: { urlTemplate: string } };
    };

    expect(data.potentialAction.target.urlTemplate).toBe(
      absoluteUrl("/productos?q={search_term_string}"),
    );
    expect(shopUrl({ q: "algo" })).toContain("q=algo");
  });

  test("la organización dice dónde entrega", () => {
    const data = organizationJsonLd() as { areaServed: { name: string }[] };
    expect(data.areaServed.map((c) => c.name)).toEqual([
      "Viedma",
      "Carmen de Patagones",
    ]);
  });
});

describe("serializeJsonLd", () => {
  test("un `</script>` en un nombre no cierra la etiqueta", () => {
    // El caso real: la vendedora pega texto con HTML adentro de una
    // descripción. Sin el escape, todo lo que sigue deja de ser datos.
    const json = serializeJsonLd(
      productJsonLd(
        createProductDetail({
          name: "Teclado </script><img src=x onerror=alert(1)>",
        }),
        [],
      ),
    );

    expect(json).not.toContain("</script>");
    expect(json).not.toContain("<img");
    // Y sigue siendo el mismo dato: el escape es del transporte, no del texto.
    expect((JSON.parse(json) as { name: string }).name).toBe(
      "Teclado </script><img src=x onerror=alert(1)>",
    );
  });
});
