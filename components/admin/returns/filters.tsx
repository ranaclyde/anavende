"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { DateRange, ResultCounter } from "@/components/admin/filters";
import { rangeLabel } from "@/components/admin/pagination";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import {
  EMPTY_FILTERS,
  RESTOCK_OPTIONS,
  hasFilters,
  filtersUrl,
  type ReturnFilters,
} from "@/modules/returns/filters";

/**
 * Sin búsqueda por texto, a propósito: a una devolución se llega por su orden.
 */
export function FilterBar({
  filters,
  total,
  perPage,
}: {
  filters: ReturnFilters;
  /** Cuántas hay con estos filtros, no cuántas entran en esta página. */
  total: number;
  perPage: number;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // Cualquier cambio vuelve a la página 1: quedarse en la 4 da una tabla vacía.
  const apply = (changes: Partial<ReturnFilters>) =>
    startTransition(() =>
      router.push(filtersUrl({ ...filters, ...changes, page: 1 })),
    );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
        <Select
          aria-label="Filtrar por reposición de stock"
          value={filters.restock}
          onChange={(e) =>
            apply({
              restock: e.target.value as ReturnFilters["restock"],
            })
          }
          className="md:w-48"
        >
          {RESTOCK_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>

        <DateRange
          from={filters.from}
          to={filters.to}
          onChange={(change) => apply(change)}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {/* Se anuncia a lectores de pantalla (§9). */}
        <ResultCounter isPending={isPending}>
          {rangeLabel({
            page: filters.page,
            perPage,
            total,
            noun: { singular: "devolución", plural: "devoluciones" },
          })}
        </ResultCounter>
        {hasFilters(filters) ? (
          <Button
            variant="tertiary"
            size="sm"
            onClick={() =>
              startTransition(() => router.push(filtersUrl(EMPTY_FILTERS)))
            }
          >
            Limpiar todo
          </Button>
        ) : null}
      </div>
    </div>
  );
}
