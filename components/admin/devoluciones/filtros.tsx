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
export function BarraDeFiltros({
  filtros,
  total,
  porPagina,
}: {
  filtros: ReturnFilters;
  /** Cuántas hay con estos filtros, no cuántas entran en esta página. */
  total: number;
  porPagina: number;
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();

  // Cualquier cambio vuelve a la página 1: quedarse en la 4 da una tabla vacía.
  const aplicar = (cambios: Partial<ReturnFilters>) =>
    iniciar(() => router.push(filtersUrl({ ...filtros, ...cambios, page: 1 })));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
        <Select
          aria-label="Filtrar por reposición de stock"
          value={filtros.restock}
          onChange={(e) =>
            aplicar({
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
          from={filtros.from}
          to={filtros.to}
          onChange={(cambio) => aplicar(cambio)}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {/* Se anuncia a lectores de pantalla (§9). */}
        <ResultCounter isPending={pendiente}>
          {rangeLabel({
            page: filtros.page,
            perPage: porPagina,
            total,
            noun: { singular: "devolución", plural: "devoluciones" },
          })}
        </ResultCounter>
        {hasFilters(filtros) ? (
          <Button
            variant="tertiary"
            size="sm"
            onClick={() =>
              iniciar(() => router.push(filtersUrl(EMPTY_FILTERS)))
            }
          >
            Limpiar todo
          </Button>
        ) : null}
      </div>
    </div>
  );
}
