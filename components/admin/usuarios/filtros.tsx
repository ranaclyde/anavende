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
export function BarraDeFiltros({
  filtros,
  total,
  porPagina,
}: {
  filtros: UserFilters;
  /** Cuántos hay con estos filtros, no cuántos entran en esta página. */
  total: number;
  /** Para el tramo: «Del 41 al 80 de 95». */
  porPagina: number;
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [texto, setTexto] = useState(filtros.q);

  const aplicar = (cambios: Partial<UserFilters>) =>
    iniciar(() => router.push(filtersUrl({ ...filtros, ...cambios, page: 1 })));

  const buscar = (q: string) => aplicar({ q });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
        <AdminSearch
          label="Buscar por nombre o email"
          placeholder="Buscar por nombre o email…"
          text={texto}
          onType={setTexto}
          onSearch={buscar}
        />

        <Select
          aria-label="Filtrar por rol"
          value={filtros.role}
          onChange={(e) =>
            aplicar({ role: e.target.value as UserFilters["role"] })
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
        <ResultCounter isPending={pendiente}>
          {rangeLabel({
            page: filtros.page,
            perPage: porPagina,
            total,
            noun: { singular: "persona", plural: "personas" },
          })}
        </ResultCounter>
        {hasFilters(filtros) ? (
          <Button
            variant="tertiary"
            size="sm"
            onClick={() => {
              setTexto("");
              iniciar(() => router.push(filtersUrl(withoutFilters(filtros))));
            }}
          >
            Limpiar todo
          </Button>
        ) : null}
      </div>
    </div>
  );
}
