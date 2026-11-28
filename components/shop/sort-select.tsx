"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { useReportFiltering } from "@/components/shop/filtering";
import { Select } from "@/components/ui/select";
import { FILTER_TYPE } from "@/lib/transitions";
import {
  SHOP_SORTS,
  urlWithChange,
  type ShopFilters,
  type ShopSort,
} from "@/modules/catalog/products/shop-filters";

/** El orden del catálogo. Es cliente porque un `<select>` no navega solo. */
export function SortSelect({ filters }: { filters: ShopFilters }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  useReportFiltering(isPending);

  return (
    <label className="flex items-center gap-2 text-body-sm text-ink-secondary">
      <span className="shrink-0">Ordenar por</span>
      <Select
        value={filters.sort}
        disabled={isPending}
        onChange={(e) => {
          // La transición deja la lista vieja en pantalla mientras llega la nueva.
          startTransition(() => {
            router.push(
              urlWithChange(filters, { sort: e.target.value as ShopSort }),
              { transitionTypes: FILTER_TYPE },
            );
          });
        }}
        // Ancho fijo: con `w-auto` la barra se mueve al ordenar. 16px en
        // teléfono: iOS amplía la página al abrir un `select` chico.
        className="h-12 w-[186px] text-body-sm max-md:text-body"
      >
        {SHOP_SORTS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </label>
  );
}
