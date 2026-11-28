import type { Metadata } from "next";

import { readCatalog, CatalogView } from "@/components/shop/catalog-view";
import {
  isCatalogIndexable,
  readShopFilters,
  shopUrl,
  type SearchParams,
} from "@/modules/catalog/products/shop-filters";
import { OPEN_GRAPH_BASE, DELIVERY_AREA } from "@/lib/seo";

const TITLE = "Productos";
const DESCRIPTION = `Teclados, mouses, auriculares y cables. ${DELIVERY_AREA}`;

/**
 * El `canonical` es la dirección normalizada, no la que llegó: si no, cada
 * forma de escribir el mismo filtro sería otra página. Lo filtrado va con
 * `noindex, follow` (el motivo está en `isCatalogIndexable`).
 */
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}): Promise<Metadata> {
  const filters = readShopFilters(await searchParams);
  const path = shopUrl(filters);

  return {
    title: TITLE,
    description: DESCRIPTION,
    alternates: { canonical: path },
    ...(isCatalogIndexable(filters)
      ? {}
      : { robots: { index: false, follow: true } }),
    openGraph: {
      ...OPEN_GRAPH_BASE,
      url: path,
      title: TITLE,
      description: DESCRIPTION,
    },
  };
}

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const filters = readShopFilters(await searchParams);
  const data = await readCatalog(filters);

  // Con dos o más categorías el título vuelve a ser genérico: nombrarlas
  // prometería un recorte que no es el que hay (los chips lo muestran entero).
  const singleCategory =
    filters.category.length === 1
      ? data.options.categories.find((c) => c.slug === filters.category[0])
      : undefined;
  const title = filters.q
    ? `Resultados para «${filters.q}»`
    : (singleCategory?.name ?? "Todos los productos");

  return (
    <div className="mx-auto w-full max-w-shop px-4 py-10 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-2 pb-7">
        <p className="text-caption font-medium tracking-wide text-ink-secondary uppercase">
          Productos
        </p>
        <h1 className="text-title text-ink">{title}</h1>
        <p className="text-body text-ink-secondary">
          Periféricos y accesorios. Entrega en Viedma, Carmen de Patagones y
          alrededores.
        </p>
      </header>

      <CatalogView
        filters={filters}
        data={data}
        placeholder="Buscá por producto, marca o categoría"
        emptyState={{
          title: "Todavía no hay productos",
          detail: "Estamos cargando el catálogo. Volvé en un rato.",
        }}
      />
    </div>
  );
}
