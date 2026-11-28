import Link from "next/link";
import { ViewTransition } from "react";

import { FilterChips, FiltersPanel } from "@/components/shop/catalog-filters";
import { FavoriteButton } from "@/components/shop/favorite";
import { PendingGrid } from "@/components/shop/filtering";
import { Pagination } from "@/components/ui/pagination";
import { SearchBox } from "@/components/shop/search-box";
import { SortSelect } from "@/components/shop/sort-select";
import { ProductCard } from "@/components/shop/product-card";
import { Button } from "@/components/ui/button";
import {
  hasShopFilters,
  PAGE_SIZE,
  pageUrl,
  urlWithoutFilters,
  type ShopFilters,
} from "@/modules/catalog/products/shop-filters";
import {
  readFilterOptions,
  readCatalogPageProducts,
} from "@/modules/catalog/products/shop";
import { favoriteIds } from "@/modules/users/favorites/queries";
import { getIdentity } from "@/lib/session";

/**
 * Lo que necesita la vista del catálogo. Aparte porque el encabezado de
 * `/productos` también usa las opciones. `favoritos` es `null` sin sesión.
 */
export async function readCatalog(filters: ShopFilters) {
  const [page, options, favorites] = await Promise.all([
    readCatalogPageProducts(filters),
    readFilterOptions(filters),
    getIdentity().then((i) => (i ? favoriteIds(i.userId) : null)),
  ]);
  return { page, options, favorites };
}

export type CatalogData = Awaited<ReturnType<typeof readCatalog>>;

/**
 * El catálogo debajo del encabezado, compartido por `/productos` y la página
 * de cada categoría. Todo el estado vive en la URL.
 */
export function CatalogView({
  filters,
  data: { page, options, favorites },
  placeholder,
  emptyState,
}: {
  filters: ShopFilters;
  data: CatalogData;
  placeholder: string;
  /** La pantalla de «todavía no hay productos», distinta en cada página. */
  emptyState: {
    title: string;
    detail: string;
    action?: { text: string; href: string };
  };
}) {
  const savedIds = new Set(favorites ?? []);
  const returnTo = pageUrl(filters, filters.page);

  const pageCount = Math.max(1, Math.ceil(page.total / PAGE_SIZE));

  return (
    <>
      {/* Búsqueda, filtros y orden. */}
      <div className="relative flex flex-wrap items-center gap-3">
        {/* `conservarFiltros`: buscar no borra los filtros que están a la vista. */}
        {/* `principal`: mientras este se ve, el del encabezado se oculta. */}
        <SearchBox
          className="min-w-60 flex-1"
          keepFilters
          section={filters.section}
          primary
          placeholder={placeholder}
        />
        {/* `total`, para el «Ver N productos» del pie del panel. */}
        <FiltersPanel filters={filters} {...options} total={page.total} />
        <SortSelect filters={filters} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 pt-5 pb-6">
        <FilterChips filters={filters} {...options} />
        <p
          className="ml-auto text-body-sm text-ink-secondary"
          // `aria-atomic`: que se lea «9 productos» y no el número suelto.
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          {page.total === 1 ? "1 producto" : `${page.total} productos`}
        </p>
      </div>

      {/* `<section>` y no `<main>`: el layout de la tienda ya abre uno. */}
      <section id="resultados" aria-label="Resultados">
        {/* «No hay nada» y «no encontramos nada para esto» no son lo mismo. */}
        {page.products.length > 0 ? (
          <>
            {/*
              Las tarjetas se reacomodan solo con el tipo `filtro`: al tocar
              una vuela la foto, y una transición acá la cortaría.
            */}
            <PendingGrid className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {page.products.map((product, i) => (
                <ViewTransition
                  key={product.slug}
                  enter={{ filtro: "tarjeta-entra", default: "none" }}
                  exit={{ filtro: "tarjeta-sale", default: "none" }}
                  update={{ filtro: "tarjeta", default: "none" }}
                  default="none"
                >
                  <li>
                    <ProductCard
                      product={product}
                      // La primera fila de la grilla más ancha.
                      eager={i < 4}
                      favoriteAction={
                        <FavoriteButton
                          shape="corazon"
                          productId={product.id}
                          name={product.name}
                          marked={savedIds.has(product.id)}
                          signedIn={favorites !== null}
                          returnTo={returnTo}
                        />
                      }
                    />
                  </li>
                </ViewTransition>
              ))}
            </PendingGrid>

            <Pagination
              page={filters.page}
              pageCount={pageCount}
              href={(n) => pageUrl(filters, n)}
            />
          </>
        ) : page.unfilteredTotal === 0 ? (
          <EmptyState {...emptyState} />
        ) : page.total > 0 ? (
          // Hay resultados, pero no en esta página (`?pagina` editado o viejo).
          <EmptyState
            title="Esa página no existe"
            detail={`El catálogo llega hasta la página ${pageCount}.`}
            action={{
              text: `Ir a la página ${pageCount}`,
              href: pageUrl(filters, pageCount),
            }}
          />
        ) : (
          <EmptyState
            title={
              filters.q
                ? `No encontramos nada para «${filters.q}»`
                : "No hay productos con estos filtros"
            }
            detail="Probá con menos filtros o buscando otra cosa."
            action={
              hasShopFilters(filters)
                ? { text: "Limpiar todo", href: urlWithoutFilters(filters) }
                : undefined
            }
          />
        )}
      </section>
    </>
  );
}

function EmptyState({
  title,
  detail,
  action,
}: {
  title: string;
  detail: string;
  action?: { text: string; href: string };
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-card bg-surface px-6 py-20 text-center shadow-md">
      <h2 className="text-heading text-ink">{title}</h2>
      <p className="max-w-prose text-body text-ink-secondary">{detail}</p>
      {action ? (
        <Button asChild variant="brand" size="lg" className="mt-2">
          <Link href={action.href}>{action.text}</Link>
        </Button>
      ) : null}
    </div>
  );
}
