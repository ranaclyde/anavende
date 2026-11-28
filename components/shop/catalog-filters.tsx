import Link from "next/link";
import { Check, X } from "lucide-react";

import { FiltersDrawer } from "@/components/shop/filters-drawer";
import { FilterPending } from "@/components/shop/filtering";
import {
  FilterGroup,
  type FilterGroupOption,
} from "@/components/shop/filter-group";
import { PriceRange, type PriceBounds } from "@/components/shop/client-filters";

import {
  toggle,
  asCategoryFilter,
  countShopFilters,
  hasShopFilters,
  urlWithChange,
  urlWithoutFilters,
  type ShopFilters,
} from "@/modules/catalog/products/shop-filters";
import { formatMoney } from "@/lib/money";
import { FILTER_TYPE } from "@/lib/transitions";
import type {
  ColorOption,
  FilterOption,
} from "@/modules/catalog/products/shop";
import { TOUCH_AREA, cn } from "@/lib/utils";

/**
 * Filtros del catálogo (RF-02). **Todo son enlaces, no controles**: se abren
 * en otra pestaña, se precargan, funcionan sin JavaScript y dejan el botón
 * atrás haciendo lo que la persona espera.
 */

type Props = {
  filters: ShopFilters;
  categories: FilterOption[];
  brands: FilterOption[];
  colors: ColorOption[];
  prices?: PriceBounds | null;
  /** Productos en oferta con los demás filtros (`readFilterOptions`). */
  onSaleCount?: number;
};

export function FiltersPanel({
  filters,
  categories,
  brands,
  colors,
  prices = null,
  onSaleCount = 0,
  total,
}: Props & { total: number }) {
  const categoryFilters = asCategoryFilter(filters);

  return (
    <FiltersDrawer
      appliedCount={countShopFilters(filters)}
      total={total}
      clearHref={hasShopFilters(filters) ? urlWithoutFilters(filters) : null}
    >
      {/* Una sola columna: con 512px no entran dos. */}
      {/*
        Sin nada en oferta, la casilla llevaría a un vacío. Si ya está puesta,
        se ve igual, para poder sacarla.
      */}
      {filters.onSale || onSaleCount > 0 ? (
        <section
          className="flex flex-col gap-2.5"
          aria-labelledby="filtro-ofertas"
        >
          <h3
            id="filtro-ofertas"
            className="text-caption font-medium tracking-wide text-ink-secondary uppercase"
          >
            Ofertas
          </h3>
          <CheckboxLink
            href={urlWithChange(filters, { onSale: !filters.onSale })}
            checked={filters.onSale}
            label="Solo productos en oferta"
          />
        </section>
      ) : null}
      {/*
        En la página de una categoría, esa categoría es un chip marcado más:
        elegir otra o destildarla lleva a `/productos`.
      */}
      <FilterGroup
        title="Categoría"
        plural="categorías"
        options={toGroupOptions(categories, categoryFilters.category, (slug) =>
          urlWithChange(categoryFilters, {
            category: toggle(categoryFilters.category, slug),
          }),
        )}
      />
      <FilterGroup
        title="Marca"
        plural="marcas"
        options={toGroupOptions(brands, filters.brand, (slug) =>
          urlWithChange(filters, { brand: toggle(filters.brand, slug) }),
        )}
      />
      <FilterGroup
        title="Color"
        plural="colores"
        options={toGroupOptions(colors, filters.color, (slug) =>
          urlWithChange(filters, { color: toggle(filters.color, slug) }),
        )}
      />
      <PriceRange filters={filters} bounds={prices} />
    </FiltersDrawer>
  );
}

/** Arma enlaces y estado acá: a la isla del grupo solo cruzan datos serializables. */
function toGroupOptions(
  options: (FilterOption | ColorOption)[],
  selected: readonly string[],
  urlFor: (slug: string) => string,
): FilterGroupOption[] {
  return options.map((o) => ({
    slug: o.slug,
    name: o.name,
    hex: "hex" in o ? o.hex : null,
    href: urlFor(o.slug),
    selected: selected.includes(o.slug),
  }));
}

/**
 * Casilla dibujada y no un `<input>`: un input real necesitaría JavaScript
 * para navegar, y perdería el atrás.
 */
function CheckboxLink({
  href,
  checked,
  label,
}: {
  href: string;
  checked: boolean;
  label: string;
}) {
  return (
    <Link
      href={href}
      transitionTypes={FILTER_TYPE}
      aria-current={checked ? "true" : undefined}
      className={cn(
        "relative flex w-fit items-center gap-2.5 rounded-pill py-1.5 pr-3 pl-1.5",
        "text-body-sm transition-colors duration-150",
        "focus-visible:shadow-focus focus-visible:outline-none",
        TOUCH_AREA,
        checked
          ? "font-medium text-brand"
          : "text-ink-secondary hover:text-ink",
      )}
    >
      <span
        className={cn(
          "grid size-5 shrink-0 place-items-center rounded-md border transition-colors duration-150",
          checked
            ? "border-brand bg-brand text-ink-inverse"
            : "border-border-strong bg-surface",
        )}
        aria-hidden="true"
      >
        {checked ? <Check className="size-3.5" strokeWidth={3} /> : null}
      </span>
      {label}
      <span className="sr-only">
        {checked ? " — quitar este filtro" : " — aplicar este filtro"}
      </span>
      <FilterPending />
    </Link>
  );
}

/** Los filtros aplicados, como chips removibles arriba de la grilla. */
export function FilterChips({ filters, categories, brands, colors }: Props) {
  if (!hasShopFilters(filters)) return null;

  const appliedChips: { key: string; label: string; href: string }[] = [];

  if (filters.q) {
    appliedChips.push({
      key: "q",
      label: `«${filters.q}»`,
      href: urlWithChange(filters, { q: "" }),
    });
  }

  // Un slug que no está en las opciones no lleva chip, y pasa: una categoría
  // sin productos activos desaparece. Por eso «Limpiar todo» no es opcional.
  const groups = [
    { key: "category", slugs: filters.category, options: categories },
    { key: "brand", slugs: filters.brand, options: brands },
    { key: "color", slugs: filters.color, options: colors },
  ] as const;

  for (const group of groups) {
    for (const slug of group.slugs) {
      const option = group.options.find((o) => o.slug === slug);
      if (!option) continue;
      appliedChips.push({
        key: `${group.key}-${slug}`,
        label: option.name,
        href: urlWithChange(filters, {
          [group.key]: toggle(group.slugs, slug),
        }),
      });
    }
  }

  if (filters.minPrice !== null || filters.maxPrice !== null) {
    appliedChips.push({
      key: "precio",
      label: priceLabel(filters),
      href: urlWithChange(filters, { minPrice: null, maxPrice: null }),
    });
  }

  if (filters.onSale) {
    appliedChips.push({
      key: "oferta",
      label: "En oferta",
      href: urlWithChange(filters, { onSale: false }),
    });
  }

  return (
    // `gap-y-4`: el área táctil sobresale 7px por lado del chip, y con menos
    // separación dos filas se pisarían.
    <ul className="flex flex-wrap items-center gap-x-2 gap-y-4">
      {appliedChips.map((p) => (
        <li key={p.key}>
          <Link
            href={p.href}
            transitionTypes={FILTER_TYPE}
            className={cn(
              "relative flex items-center gap-1.5 rounded-full border border-brand-tint-border bg-brand-tint",
              "py-1.5 pr-2 pl-3 text-caption font-medium whitespace-nowrap text-brand",
              "transition-colors duration-150 hover:border-brand hover:bg-brand hover:text-ink-inverse",
              "focus-visible:shadow-focus focus-visible:outline-none",
              TOUCH_AREA,
            )}
          >
            {p.label}
            <X className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="sr-only">Quitar este filtro</span>
            <FilterPending />
          </Link>
        </li>
      ))}

      <li>
        <Link
          href={urlWithoutFilters(filters)}
          transitionTypes={FILTER_TYPE}
          className={cn(
            "relative rounded-full px-2 py-1.5 text-caption font-medium text-ink-secondary underline underline-offset-2",
            "transition-colors duration-150 hover:text-brand",
            "focus-visible:shadow-focus focus-visible:outline-none",
            TOUCH_AREA,
          )}
        >
          Limpiar todo
          <FilterPending />
        </Link>
      </li>
    </ul>
  );
}

/** «$ 5.000,00 – $ 20.000,00», «Desde $ 5.000,00» o «Hasta $ 20.000,00». */
function priceLabel(f: ShopFilters): string {
  const min = f.minPrice !== null ? formatMoney(String(f.minPrice)) : null;
  const max = f.maxPrice !== null ? formatMoney(String(f.maxPrice)) : null;

  if (min !== null && max !== null) return `${min} – ${max}`;
  if (min !== null) return `Desde ${min}`;
  return `Hasta ${max}`;
}
