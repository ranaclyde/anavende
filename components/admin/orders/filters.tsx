"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import {
  AdminSearch,
  DateRange,
  ResultCounter,
} from "@/components/admin/filters";
import { rangeLabel } from "@/components/admin/pagination";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import {
  ORIGINS,
  hasFilters,
  withoutFilters,
  filtersUrl,
  type OrderFilters,
  type Tab,
} from "@/modules/orders/filters-admin";

/** La regla vive en `queries-admin.ts`; esto es cómo se dice. */
const TAB_DATE: Record<Tab, string> = {
  activas: "fecha de carga",
  finalizadas: "fecha de entrega",
  canceladas: "fecha de cancelación",
  todas: "fecha de carga",
};

/**
 * Todo va en la URL. Cualquier cambio vuelve a la página 1: quedarse en la 4
 * da una tabla vacía que parece un error.
 */
export function FilterBar({
  filters,
  total,
  perPage,
}: {
  filters: OrderFilters;
  /** Cuántas hay con estos filtros, no cuántas entran en esta página. */
  total: number;
  perPage: number;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [text, setText] = useState(filters.q);

  const apply = (changes: Partial<OrderFilters>) => {
    startTransition(() =>
      router.push(filtersUrl({ ...filters, ...changes, page: 1 })),
    );
  };

  const search = (q: string) => apply({ q });

  const clearAll = () => {
    setText("");
    startTransition(() => router.push(filtersUrl(withoutFilters(filters))));
  };

  const filtered = hasFilters(filters);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
        <AdminSearch
          label="Buscar por número de orden, nombre o email del comprador"
          placeholder="Buscar por número, nombre o email…"
          text={text}
          onType={setText}
          onSearch={search}
        />

        <Select
          aria-label="Filtrar por origen"
          value={filters.origin}
          onChange={(e) =>
            apply({ origin: e.target.value as OrderFilters["origin"] })
          }
          className="md:w-44"
        >
          {ORIGINS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>

        <DateRange
          from={filters.from}
          to={filters.to}
          onChange={(change) => apply(change)}
          byWhichDate={TAB_DATE[filters.tab]}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {/* Se anuncia a lectores de pantalla (§9). */}
        <ResultCounter isPending={isPending}>
          {rangeLabel({
            page: filters.page,
            perPage,
            total,
            noun: { singular: "orden", plural: "órdenes" },
          })}
        </ResultCounter>
        {filtered ? (
          <Button variant="tertiary" size="sm" onClick={clearAll}>
            Limpiar todo
          </Button>
        ) : null}
      </div>
    </div>
  );
}
