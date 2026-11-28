"use client";

import { ArrowRight, X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";

import { useReportFiltering } from "@/components/shop/filtering";
import {
  readShopFilters,
  searchParamsFromUrl,
  urlWithChange,
} from "@/modules/catalog/products/shop-filters";
import { FILTER_TYPE } from "@/lib/transitions";
import { cn } from "@/lib/utils";

/** Buscador (DESIGN-REFERENCE §6.2). */
export function SearchBox({
  className,
  autoFocus,
  placeholder = "Buscar productos...",
  keepFilters = false,
  section = null,
  primary = false,
  size = "normal",
}: {
  className?: string;
  autoFocus?: boolean;
  placeholder?: string;
  /**
   * El buscador de la página: mientras está a la vista, el del encabezado no
   * se dibuja (la regla está en `globals.css`).
   */
  primary?: boolean;
  /** `compacto` es el del encabezado. */
  size?: "normal" | "compacto";
  /**
   * Conserva los filtros puestos al buscar. Por omisión se descartan: en el
   * encabezado se busca para empezar, y arrastrarlos sería un filtro invisible.
   */
  keepFilters?: boolean;
  /** La categoría de la página, para buscar dentro de ella. */
  section?: string | null;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [isPending, startTransition] = useTransition();
  useReportFiltering(isPending);
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [value, setValue] = useState(params.get("q") ?? "");
  const compact = size === "compacto";

  // Avisa cuándo dejó de verse, para que vuelva el del encabezado. El atributo
  // va directo al DOM porque lo lee una regla de CSS: el scroll no renderiza.
  useEffect(() => {
    const el = formRef.current;
    if (!primary || !el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        el.toggleAttribute("data-fuera-de-vista", !entry.isIntersecting);
      },
      { threshold: 0 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [primary]);

  const search = (e: React.FormEvent) => {
    e.preventDefault();
    const q = value.trim();

    if (!keepFilters) {
      router.push(q ? `/productos?q=${encodeURIComponent(q)}` : "/productos");
      return;
    }

    const currentFilters = readShopFilters(
      searchParamsFromUrl(params),
      section,
    );
    startTransition(() => {
      router.push(urlWithChange(currentFilters, { q }), {
        transitionTypes: FILTER_TYPE,
      });
    });
  };

  const clear = () => {
    setValue("");
    inputRef.current?.focus();
  };

  return (
    <form
      ref={formRef}
      role="search"
      onSubmit={search}
      data-buscador-principal={primary ? "" : undefined}
      className={cn("relative w-full", className)}
    >
      <label htmlFor={id} className="sr-only">
        Buscar productos
      </label>
      <input
        id={id}
        ref={inputRef}
        type="search"
        name="q"
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        className={cn(
          "peer w-full rounded-pill border border-border bg-surface",
          "text-ink transition-colors duration-150",
          "placeholder:text-ink-secondary focus:border-border-strong",
          // `max-md:text-body`: iOS Safari amplía la página al enfocar un
          // campo de menos de 16px, y no lo deshace al salir.
          compact
            ? "h-10 pl-4 text-body-sm max-md:text-body shadow-sm"
            : "h-12 pl-5 text-body",
          compact
            ? value
              ? "pr-[72px]"
              : "pr-11"
            : value
              ? "pr-[88px]"
              : "pr-13",
          // La cruz nativa de `type=search` se cambia por un botón accesible.
          "[&::-webkit-search-cancel-button]:appearance-none",
        )}
      />

      {value && (
        <button
          type="button"
          onClick={clear}
          className={cn(
            "absolute top-1/2 grid -translate-y-1/2 place-items-center",
            "rounded-pill text-ink-tertiary transition-colors duration-150",
            "hover:bg-surface-sunken hover:text-ink",
            compact ? "right-[42px] size-7" : "right-[52px] size-8",
          )}
        >
          <X aria-hidden className="size-4" />
          <span className="sr-only">Limpiar la búsqueda</span>
        </button>
      )}

      <button
        type="submit"
        className={cn(
          "absolute top-1/2 right-1 grid -translate-y-1/2 place-items-center",
          "rounded-pill bg-brand text-ink-inverse shadow-brand",
          compact ? "size-8" : "size-10 max-md:size-11",
          // `shadow-brand` pisa la del anillo: se vuelve a pedir.
          "focus-visible:shadow-focus",
          "transition-colors duration-150 hover:bg-brand-hover active:bg-brand-active",
        )}
      >
        <ArrowRight aria-hidden className="size-4" />
        <span className="sr-only">Buscar</span>
      </button>
    </form>
  );
}
