"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import {
  BuscadorDelPanel,
  RangoDeFechas,
  ContadorDeResultados,
} from "@/components/admin/filtros";
import { rangeLabel } from "@/components/admin/paginacion";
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
const FECHA_DE_LA_SOLAPA: Record<Tab, string> = {
  activas: "fecha de carga",
  finalizadas: "fecha de entrega",
  canceladas: "fecha de cancelación",
  todas: "fecha de carga",
};

/**
 * Todo va en la URL. Cualquier cambio vuelve a la página 1: quedarse en la 4
 * da una tabla vacía que parece un error.
 */
export function BarraDeFiltros({
  filtros,
  total,
  porPagina,
}: {
  filtros: OrderFilters;
  /** Cuántas hay con estos filtros, no cuántas entran en esta página. */
  total: number;
  porPagina: number;
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [texto, setTexto] = useState(filtros.q);

  const aplicar = (cambios: Partial<OrderFilters>) => {
    iniciar(() => router.push(filtersUrl({ ...filtros, ...cambios, page: 1 })));
  };

  const buscar = (q: string) => aplicar({ q });

  const limpiarTodo = () => {
    setTexto("");
    iniciar(() => router.push(filtersUrl(withoutFilters(filtros))));
  };

  const filtrado = hasFilters(filtros);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
        <BuscadorDelPanel
          etiqueta="Buscar por número de orden, nombre o email del comprador"
          marcador="Buscar por número, nombre o email…"
          texto={texto}
          alEscribir={setTexto}
          alBuscar={buscar}
        />

        <Select
          aria-label="Filtrar por origen"
          value={filtros.origin}
          onChange={(e) =>
            aplicar({ origin: e.target.value as OrderFilters["origin"] })
          }
          className="md:w-44"
        >
          {ORIGINS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>

        <RangoDeFechas
          desde={filtros.from}
          hasta={filtros.to}
          alCambiar={(cambio) =>
            aplicar(
              "desde" in cambio ? { from: cambio.desde } : { to: cambio.hasta },
            )
          }
          porQueFecha={FECHA_DE_LA_SOLAPA[filtros.tab]}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {/* Se anuncia a lectores de pantalla (§9). */}
        <ContadorDeResultados pendiente={pendiente}>
          {rangeLabel({
            page: filtros.page,
            perPage: porPagina,
            total,
            noun: { singular: "orden", plural: "órdenes" },
          })}
        </ContadorDeResultados>
        {filtrado ? (
          <Button variant="tertiary" size="sm" onClick={limpiarTodo}>
            Limpiar todo
          </Button>
        ) : null}
      </div>
    </div>
  );
}
