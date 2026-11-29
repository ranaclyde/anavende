"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { AdminSearch, ResultCounter } from "@/components/admin/filters";
import { rangeLabel } from "@/components/admin/pagination";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import {
  ROLES,
  hasFilters,
  withoutFilters,
  filtersUrl,
  type UserFilters,
} from "@/modules/users/admin/filters";

/**
 * Búsqueda y rol del listado de usuarios — RF-26. El estado va en solapas
 * (`usuarios/solapas.tsx`). Todo se escribe en la URL.
 */
export function FilterBar({
  filters,
  total,
  perPage,
}: {
  filters: UserFilters;
  /** Cuántos hay con estos filtros, no cuántos entran en esta página. */
  total: number;
  /** Para el tramo: «Del 41 al 80 de 95». */
  perPage: number;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [text, setText] = useState(filters.q);

  const apply = (changes: Partial<UserFilters>) =>
    startTransition(() =>
      router.push(filtersUrl({ ...filters, ...changes, page: 1 })),
    );

  const search = (q: string) => apply({ q });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
        <AdminSearch
          label="Buscar por nombre o email"
          placeholder="Buscar por nombre o email…"
          text={text}
          onType={setText}
          onSearch={search}
        />

        <Select
          aria-label="Filtrar por rol"
          value={filters.role}
          onChange={(e) =>
            apply({ role: e.target.value as UserFilters["role"] })
          }
          className="md:w-48"
        >
          {ROLES.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <ResultCounter isPending={isPending}>
          {rangeLabel({
            page: filters.page,
            perPage,
            total,
            noun: { singular: "persona", plural: "personas" },
          })}
        </ResultCounter>
        {hasFilters(filters) ? (
          <Button
            variant="tertiary"
            size="sm"
            onClick={() => {
              setText("");
              startTransition(() =>
                router.push(filtersUrl(withoutFilters(filters))),
              );
            }}
          >
            Limpiar todo
          </Button>
        ) : null}
      </div>
    </div>
  );
}
