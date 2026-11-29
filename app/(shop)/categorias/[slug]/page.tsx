import type { Metadata } from "next";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { StructuredData } from "@/components/seo/structured-data";
import { readCatalog, CatalogView } from "@/components/shop/catalog-view";
import { categoryBreadcrumbsJsonLd } from "@/lib/structured-data";
import { OPEN_GRAPH_BASE, metaDescription, DELIVERY_AREA } from "@/lib/seo";
import { TOUCH_AREA, cn } from "@/lib/utils";
import { readCategoryPage } from "@/modules/catalog/products/shop-categories";
import {
  isCatalogIndexable,
  readShopFilters,
  shopUrl,
  type SearchParams,
} from "@/modules/catalog/products/shop-filters";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
};

/**
 * El título nombra la zona porque es lo que se busca («auriculares en
 * Viedma»); el `template` del sitio le suma «· AnaVende». La categoría no
 * cuenta como filtro: se indexa sin filtros, como el catálogo.
 */
export async function generateMetadata({
  params,
  searchParams,
}: Props): Promise<Metadata> {
  const { slug } = await params;
  const category = await readCategoryPage(slug);
  if (!category) return {};

  const filters = readShopFilters(await searchParams, category.slug);
  const path = shopUrl(filters);
  const title = `${category.name} en Viedma y Patagones`;
  const description = category.text
    ? metaDescription(category.text)
    : `${category.name} en AnaVende. ${DELIVERY_AREA}`;

  return {
    title,
    description,
    alternates: { canonical: path },
    ...(isCatalogIndexable(filters)
      ? {}
      : { robots: { index: false, follow: true } }),
    openGraph: {
      ...OPEN_GRAPH_BASE,
      url: path,
      title,
      description,
    },
  };
}

/**
 * El catálogo con la categoría fija (`filters.section`). Existe para los
 * buscadores: en `/productos` la categoría es un filtro, y lo filtrado es
 * `noindex`.
 */
export default async function CategoryPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const category = await readCategoryPage(slug);
  if (!category) notFound();

  const filters = readShopFilters(await searchParams, category.slug);
  const data = await readCatalog(filters);

  return (
    <div className="mx-auto w-full max-w-shop px-4 py-10 sm:px-6 lg:px-8">
      {/* Las mismas migas de arriba del título, para los buscadores. */}
      <StructuredData data={[categoryBreadcrumbsJsonLd(category)]} />

      <header className="flex flex-col gap-2 pb-7">
        <Breadcrumbs name={category.name} />
        <h1 className="text-title text-ink">{category.name}</h1>
        {/* El texto de la vendedora puede llegar a tres renglones. */}
        <p className="max-w-prose text-body text-ink-secondary">
          {category.text ??
            "Periféricos y accesorios. Entrega en Viedma, Carmen de Patagones y alrededores."}
        </p>
      </header>

      <CatalogView
        filters={filters}
        data={data}
        placeholder={`Buscá en ${category.name.toLowerCase()}`}
        emptyState={{
          title: `Todavía no hay productos en ${category.name}`,
          detail: "Mirá lo que hay en las otras categorías.",
          action: { text: "Ver las categorías", href: "/categorias" },
        }}
      />
    </div>
  );
}

function Breadcrumbs({ name }: { name: string }) {
  return (
    <nav aria-label="Miga de pan">
      <ol className="flex flex-wrap items-center gap-1 text-body-sm text-ink-secondary">
        <li>
          {/* La zona sensible se estira a 44px sin tocar el dibujo (§9). */}
          <Link
            href="/categorias"
            className={cn("relative rounded-pill hover:text-ink", TOUCH_AREA)}
          >
            Categorías
          </Link>
        </li>
        <li aria-hidden className="text-ink-tertiary">
          <ChevronRight className="size-4" />
        </li>
        <li aria-current="page" className="text-ink">
          {name}
        </li>
      </ol>
    </nav>
  );
}
