"use client";

import { Search, X } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";

import {
  CATEGORY_ROW_ITEM_WIDTH,
  CategoryRow,
  SquareCategoryCard,
  RowCategoryCard,
} from "@/components/shop/category-card";
import { Button } from "@/components/ui/button";
import { WhatsAppIcon } from "@/components/ui/whatsapp-icon";
import { cn } from "@/lib/utils";
import {
  whatsappLink,
  noResultsMessage,
  generalInquiryMessage,
} from "@/lib/whatsapp";
import {
  splitCategories,
  type ShopCategory,
} from "@/modules/catalog/products/categories";

/**
 * El buscador y las secciones de la página de categorías (RF-35). Filtra en el
 * navegador: ya vinieron todas con la página.
 *
 * La búsqueda va a la dirección con `history.replaceState` y no con el
 * router, para que escribir no le pida al servidor que vuelva a pintar (Next
 * sincroniza `useSearchParams` con la API nativa).
 */
export function CategoryList({
  categories,
  featuredLimit,
  whatsapp,
  initialQuery,
}: {
  categories: ShopCategory[];
  featuredLimit: number;
  /** El número de la configuración, o `null` si no hay. */
  whatsapp: string | null;
  /** El `?q=` con que se llegó: la primera pintura ya viene filtrada. */
  initialQuery: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const id = useId();
  const { featured, withProducts, total, searching } = splitCategories(
    categories,
    query,
    featuredLimit,
  );

  function search(value: string) {
    setQuery(value);
    const url = new URL(window.location.href);
    if (value.trim()) url.searchParams.set("q", value);
    else url.searchParams.delete("q");
    window.history.replaceState(null, "", url);
  }

  const noCategories = categories.length === 0;
  const noResults = searching && total === 0;

  return (
    <div className="flex flex-col gap-16 sm:gap-20">
      {noCategories ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-body text-ink-secondary">
            Todavía no hay categorías.
          </p>
          <Button asChild variant="secondary">
            <Link href="/productos">Ver el catálogo</Link>
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-10">
          <div className="flex flex-col gap-3">
            <label htmlFor={id} className="sr-only">
              Buscar una categoría
            </label>
            {/* Sin botón de enviar: filtra mientras se escribe. */}
            <div className="relative w-full max-w-140">
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-5 size-5 -translate-y-1/2 text-ink-tertiary"
              />
              <input
                id={id}
                type="search"
                value={query}
                onChange={(e) => search(e.target.value)}
                placeholder="Buscá una categoría…"
                autoComplete="off"
                enterKeyHint="search"
                className={cn(
                  "h-12 w-full rounded-pill border border-border bg-surface pl-13 text-body text-ink",
                  "transition-colors duration-150 placeholder:text-ink-secondary focus:border-border-strong",
                  query ? "pr-12" : "pr-5",
                  // La cruz nativa se cambia por un botón accesible.
                  "[&::-webkit-search-cancel-button]:appearance-none",
                )}
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => search("")}
                  className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-pill text-ink-tertiary transition-colors duration-150 hover:bg-surface-sunken hover:text-ink"
                >
                  <X aria-hidden className="size-4" />
                  <span className="sr-only">Limpiar la búsqueda</span>
                </button>
              ) : null}
            </div>
            {/* Se anuncia al escribir cuántas quedaron. */}
            <p aria-live="polite" className="text-body-sm text-ink-secondary">
              {total === 1 ? "1 categoría" : `${total} categorías`}
            </p>
          </div>

          {featured.length > 0 ? (
            <Section title="Destacadas">
              <CategoryRow gridClasses="sm:grid-cols-4 lg:grid-cols-7">
                {featured.map((c) => (
                  <li key={c.id} className={CATEGORY_ROW_ITEM_WIDTH}>
                    <SquareCategoryCard
                      category={c}
                      imageUrl={c.imageUrl}
                      quantity={c.quantity}
                      sizes="(min-width: 1024px) 15vw, (min-width: 640px) 25vw, 40vw"
                    />
                  </li>
                ))}
              </CategoryRow>
            </Section>
          ) : null}

          {withProducts.length > 0 ? (
            <Section title={searching ? "Resultados" : "Todas, de la A a la Z"}>
              <RowList>
                {withProducts.map((c) => (
                  <li key={c.id}>
                    <RowCategoryCard
                      category={c}
                      thumbnailUrl={c.thumbnailUrl}
                      quantity={c.quantity}
                    />
                  </li>
                ))}
              </RowList>
            </Section>
          ) : null}
        </div>
      )}

      <ClosingSection
        whatsapp={whatsapp}
        unmatchedQuery={noResults ? query : null}
      />
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-5">
      <h2 id={id} className="text-heading text-ink">
        {title}
      </h2>
      {children}
    </section>
  );
}

function RowList({ children }: { children: React.ReactNode }) {
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {children}
    </ul>
  );
}

/**
 * El cierre, siempre al final; con una búsqueda sin resultados hace de estado
 * vacío. Sin número configurado no hay botón de WhatsApp: un `wa.me/` sin
 * destino abre WhatsApp en la nada.
 */
function ClosingSection({
  whatsapp,
  unmatchedQuery,
}: {
  whatsapp: string | null;
  unmatchedQuery: string | null;
}) {
  const id = useId();
  const message =
    unmatchedQuery !== null
      ? noResultsMessage(unmatchedQuery)
      : generalInquiryMessage();

  return (
    <section aria-labelledby={id} className="flex flex-col items-start gap-3">
      <h2 id={id} className="text-heading text-balance text-ink">
        {unmatchedQuery !== null
          ? `No encontramos «${unmatchedQuery.trim()}»`
          : "¿No encontrás lo que buscás?"}
      </h2>
      {whatsapp ? (
        <>
          <p className="max-w-prose text-body text-ink-secondary">
            Escribinos y te decimos si lo tenemos o si pensamos traerlo.
          </p>
          <Button asChild variant="secondary" className="mt-2">
            <a
              href={whatsappLink(whatsapp, message)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <WhatsAppIcon />
              Escribinos por WhatsApp
            </a>
          </Button>
        </>
      ) : (
        <p className="max-w-prose text-body text-ink-secondary">
          <Link
            href="/contacto"
            className="font-medium text-brand underline-offset-4 hover:underline"
          >
            Escribinos
          </Link>{" "}
          y te decimos si lo tenemos o si pensamos traerlo.
        </p>
      )}
    </section>
  );
}
