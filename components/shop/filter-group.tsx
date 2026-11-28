"use client";

import Link from "next/link";
import { Check, ChevronDown } from "lucide-react";
import { useId, useState } from "react";

import { FilterPending } from "@/components/shop/filtering";
import { normalizeText } from "@/lib/text";
import { FILTER_TYPE } from "@/lib/transitions";
import { TOUCH_AREA, cn } from "@/lib/utils";

/**
 * Cuántas opciones se ven sin abrir el grupo; pasado este número lleva «Ver
 * las N» y buscador. Alcanza porque llegan ordenadas por cantidad de productos.
 */
const VISIBLE_COUNT = 8;

/** Una opción ya resuelta en el servidor. */
export type FilterGroupOption = {
  slug: string;
  name: string;
  hex: string | null;
  href: string;
  selected: boolean;
};

/**
 * Un grupo de chips multiselección (RF-02): dentro del grupo las opciones se
 * suman y entre grupos se cruzan. Es isla solo para recortar y buscar; lo
 * abierto y lo buscado sobreviven a la navegación porque el grupo no cambia de
 * lugar en el árbol.
 */
export function FilterGroup({
  title,
  plural,
  options,
}: {
  title: string;
  plural: string;
  options: FilterGroupOption[];
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const listId = useId();

  if (options.length === 0) return null;

  const hasOverflow = options.length > VISIBLE_COUNT;
  const searched = normalizeText(query);

  // El buscador mira la lista entera, esté abierto el grupo o no.
  const shownOptions = !hasOverflow
    ? options
    : searched
      ? options.filter((o) => normalizeText(o.name).includes(searched))
      : open
        ? options
        : // Lo elegido se ve siempre: si no, no se podría sacar desde acá.
          options.filter((o, i) => i < VISIBLE_COUNT || o.selected);

  return (
    <div className="flex flex-col gap-2.5">
      <h3 className="text-caption font-medium tracking-wide text-ink-secondary uppercase">
        {title}
      </h3>

      {/* Desde el principio: aparecer al abrir empujaba los chips. */}
      {hasOverflow ? (
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={`Buscar ${plural}`}
          placeholder={`Buscar ${plural}`}
          className={cn(
            "h-10 w-full rounded-pill border border-border bg-surface-sunken px-4",
            // 16px en teléfono: con menos, iOS Safari amplía la página al enfocar.
            "text-body-sm text-ink max-md:text-body placeholder:text-ink-secondary",
            "focus-visible:border-border-strong focus-visible:shadow-focus focus-visible:outline-none",
          )}
        />
      ) : null}

      {shownOptions.length > 0 ? (
        <ul id={listId} className="flex flex-wrap gap-2">
          {shownOptions.map((o) => (
            <li key={o.slug}>
              <Chip option={o} />
            </li>
          ))}
        </ul>
      ) : (
        <p
          id={listId}
          role="status"
          className="text-body-sm text-ink-secondary"
        >
          Ninguna coincide con «{query.trim()}».
        </p>
      )}

      {hasOverflow && !searched ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen(!open)}
          className={cn(
            "relative flex w-fit items-center gap-1.5 rounded-pill py-1 text-body-sm font-medium text-brand",
            "transition-colors duration-150 hover:text-brand-hover",
            "focus-visible:shadow-focus focus-visible:outline-none",
            TOUCH_AREA,
          )}
        >
          {open ? "Ver menos" : `Ver las ${options.length} ${plural}`}
          <ChevronDown
            aria-hidden
            className={cn(
              "size-4 transition-transform duration-150 motion-reduce:transition-none",
              open && "rotate-180",
            )}
          />
        </button>
      ) : null}
    </div>
  );
}

function Chip({ option: o }: { option: FilterGroupOption }) {
  return (
    <Link
      href={o.href}
      transitionTypes={FILTER_TYPE}
      aria-current={o.selected ? "true" : undefined}
      className={cn(
        "relative flex items-center gap-2 rounded-full border py-2 pr-3 pl-3",
        "text-body-sm whitespace-nowrap transition-colors duration-150",
        "focus-visible:shadow-focus focus-visible:outline-none",
        // Los 3px que el área táctil sobresale caben en el `gap-2` de la lista.
        TOUCH_AREA,
        // Tinte y no relleno sólido: con la cara del botón principal se leía
        // como una acción.
        o.selected
          ? "border-brand bg-brand-tint font-medium text-brand"
          : "border-border bg-surface text-ink-secondary hover:border-border-strong hover:text-ink",
      )}
    >
      {o.hex ? (
        <span
          className="size-3.5 shrink-0 rounded-full border border-border"
          style={{ backgroundColor: o.hex }}
          aria-hidden="true"
        />
      ) : null}
      <span className="min-w-0">{o.name}</span>
      {o.selected ? (
        // El color no puede ser el único portador del estado.
        <Check
          aria-hidden
          className="-mr-0.5 size-3.5 shrink-0"
          strokeWidth={3}
        />
      ) : null}
      <span className="sr-only">
        {o.selected ? " — quitar este filtro" : " — aplicar este filtro"}
      </span>
      <FilterPending />
    </Link>
  );
}
