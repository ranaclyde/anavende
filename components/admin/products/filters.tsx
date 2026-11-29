"use client";

import { ArrowDownWideNarrow, ArrowUpNarrowWide } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { AdminSearch, ResultCounter } from "@/components/admin/filters";
import { rangeLabel } from "@/components/admin/pagination";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import {
  SearchableSelect,
  type SelectOption,
} from "@/components/ui/searchable-select";
import {
  NATURAL_DIRECTION,
  STOCK_FILTERS,
  SORTS,
  hasFilters,
  withoutFilters,
  filtersUrl,
  type ProductFilters,
  type ProductSort,
} from "@/modules/catalog/products/filters";
import type { CatalogOption } from "@/modules/catalog/products/queries";

/**
 * Todo vive en la URL. La navegación va en una transición para que React deje
 * la tabla anterior a la vista mientras llega la nueva, en vez de vaciarla.
 */
export function FilterBar({
  filters,
  brands,
  categories,
  shown,
  total,
  perPage,
}: {
  filters: ProductFilters;
  brands: CatalogOption[];
  categories: CatalogOption[];
  shown: number;
  total: number;
  perPage: number;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [text, setText] = useState(filters.q);
  const orderId = useId();

  // Todo cambio vuelve a la página 1: la 3 puede quedar vacía al filtrar.
  const apply = (changes: Partial<ProductFilters>) => {
    startTransition(() =>
      router.push(filtersUrl({ ...filters, ...changes, page: 1 })),
    );
  };

  const search = (q: string) => apply({ q });

  const clearAll = () => {
    setText("");
    startTransition(() => router.push(filtersUrl(withoutFilters(filters))));
  };

  // Un criterio nuevo arranca por su dirección natural, no hereda la anterior.
  const changeSort = (order: ProductSort) =>
    apply({ sort: order, dir: NATURAL_DIRECTION[order] });

  const filtered = hasFilters(filters);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
        <AdminSearch
          label="Buscar productos por nombre, marca o descripción"
          placeholder="Buscar por nombre, marca o descripción…"
          text={text}
          onType={setText}
          onSearch={search}
        />

        {/* En el teléfono, dos columnas: apilados dejan la tabla afuera. */}
        <div className="grid grid-cols-2 gap-2 md:flex md:flex-wrap md:items-center">
          <SearchableSelect
            aria-label="Filtrar por categoría"
            value={filters.category}
            onValueChange={(category) => apply({ category })}
            options={withAll("Todas las categorías", categories)}
            placeholder="Todas las categorías"
            searchPlaceholder="Buscar una categoría…"
            noResults="No hay ninguna categoría con ese nombre."
            className="md:w-48"
          />

          <SearchableSelect
            aria-label="Filtrar por marca"
            value={filters.brand}
            onValueChange={(brand) => apply({ brand })}
            options={withAll("Todas las marcas", brands)}
            placeholder="Todas las marcas"
            searchPlaceholder="Buscar una marca…"
            noResults="No hay ninguna marca con ese nombre."
            className="md:w-48"
          />

          {/* El `div` es por la grilla: `Select` envuelve al `<select>` en un
              `div` propio, y su `className` cae en el control. */}
          <div className="col-span-2 md:col-span-1">
            <Select
              aria-label="Filtrar por stock"
              value={filters.stock}
              onChange={(e) =>
                apply({
                  stock: e.target.value as ProductFilters["stock"],
                })
              }
              className="md:w-40"
            >
              {STOCK_FILTERS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex items-center gap-3">
          {/* Se anuncia: quien no ve la tabla se entera igual. */}
          <ResultCounter isPending={isPending}>
            {/* «Del 1 al 40 de 52 productos», «3 de 52…» o «52…». */}
            {shown > perPage
              ? rangeLabel({
                  page: filters.page,
                  perPage,
                  total: shown,
                  noun: { singular: "producto", plural: "productos" },
                })
              : filtered
                ? `${shown} de ${count(total)}`
                : count(total)}
          </ResultCounter>
          {filtered ? (
            <Button variant="tertiary" size="sm" onClick={clearAll}>
              Limpiar todo
            </Button>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor={`${orderId}-orden`}
            className="text-body-sm text-ink-secondary"
          >
            Ordenar por
          </label>
          <Select
            id={`${orderId}-orden`}
            value={filters.sort}
            onChange={(e) => changeSort(e.target.value as ProductSort)}
            className="w-48"
          >
            {SORTS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
          {/* «Destacados» es una bandera, no una escala: darla vuelta pondría
              arriba lo no destacado. */}
          {filters.sort === "destacados" ? null : (
            <Button
              variant="secondary"
              size="icon"
              onClick={() =>
                apply({ dir: filters.dir === "asc" ? "desc" : "asc" })
              }
              title={
                filters.dir === "asc" ? "De mayor a menor" : "De menor a mayor"
              }
            >
              {filters.dir === "asc" ? (
                <ArrowUpNarrowWide aria-hidden />
              ) : (
                <ArrowDownWideNarrow aria-hidden />
              )}
              <span className="sr-only">
                {filters.dir === "asc"
                  ? "Ordenar de mayor a menor"
                  : "Ordenar de menor a mayor"}
              </span>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function count(n: number): string {
  return n === 1 ? "1 producto" : `${n} productos`;
}

/** Las inactivas quedan: filtrar por ellas encuentra productos inactivos. */
function withAll(all: string, options: CatalogOption[]): SelectOption[] {
  return [
    { value: "", label: all },
    ...options.map((o) => ({
      value: o.id,
      label: o.name,
      note: o.isActive ? undefined : "inactiva",
    })),
  ];
}
