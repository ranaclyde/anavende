"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import {
  shopPath,
  urlWithChange,
  type ShopFilters,
} from "@/modules/catalog/products/shop-filters";
import { useReportFiltering } from "@/components/shop/filtering";
import { Slider } from "@/components/ui/slider";
import { FILTER_TYPE } from "@/lib/transitions";
import { cn } from "@/lib/utils";

const DEBOUNCE_MS = 700;

/** Pesos enteros, o `null` si el campo está vacío o no es un número. */
function toPesos(text: string): number | null {
  if (text.trim() === "") return null;
  const n = Number.parseInt(text, 10);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

const toText = (n: number | null) => (n === null ? "" : String(n));

/** Los precios finales extremos del catálogo, en pesos enteros. */
export type PriceBounds = { min: number; max: number };

/** Unos cien pasos redondos entre punta y punta: de a $ 1, la manija no se lee. */
function stepFor({ min, max }: PriceBounds): number {
  const range = max - min;
  if (range <= 100) return 1;
  return 10 ** (Math.floor(Math.log10(range)) - 2);
}

const pesoFormat = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

/**
 * El rango de precio, sin «Aplicar»: se aplica tras la espera, con Enter o al
 * salir del campo. Con `replace`, para no dejar una entrada del historial por
 * pausa. Sin JavaScript sigue siendo un formulario GET.
 *
 * Con «Desde» mayor que «Hasta» la espera no aplica: se darían vuelta los dos
 * campos a mitad de escribir («Hasta 2» camino a 20.000).
 */
export function PriceRange({
  filters,
  bounds,
}: {
  filters: ShopFilters;
  /** `null` con el catálogo vacío o un solo precio: no hay nada que deslizar. */
  bounds: PriceBounds | null;
}) {
  const router = useRouter();
  // La transición avisa cuándo termina: mientras, la grilla se atenúa.
  const [isPending, startTransition] = useTransition();
  useReportFiltering(isPending);
  const [from, setFrom] = useState(toText(filters.minPrice));
  const [to, setTo] = useState(toText(filters.maxPrice));
  const debounceTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Si el precio cambia desde afuera, los campos lo siguen. Al renderizar y no
  // con un efecto, que pintaría una vez el valor viejo. Si el cambio salió de
  // estos campos no se toca, para no pisar lo que se está tipeando.
  const [previous, setPrevious] = useState([
    filters.minPrice,
    filters.maxPrice,
  ]);
  if (previous[0] !== filters.minPrice || previous[1] !== filters.maxPrice) {
    setPrevious([filters.minPrice, filters.maxPrice]);
    if (toPesos(from) !== filters.minPrice) setFrom(toText(filters.minPrice));
    if (toPesos(to) !== filters.maxPrice) setTo(toText(filters.maxPrice));
  }

  useEffect(() => () => clearTimeout(debounceTimer.current), []);

  const apply = (d: string, h: string, evenIfInverted: boolean) => {
    clearTimeout(debounceTimer.current);
    let min = toPesos(d);
    let max = toPesos(h);
    if (min !== null && max !== null && min > max) {
      if (!evenIfInverted) return;
      // Acá también, o la dirección y los campos dirían lo contrario.
      [min, max] = [max, min];
    }
    if (min === filters.minPrice && max === filters.maxPrice) return;
    startTransition(() => {
      router.replace(urlWithChange(filters, { minPrice: min, maxPrice: max }), {
        scroll: false,
        transitionTypes: FILTER_TYPE,
      });
    });
  };

  const scheduleApply = (d: string, h: string) => {
    clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => apply(d, h, false), DEBOUNCE_MS);
  };

  // Una manija en su punta es «sin límite»: si no, mover solo la de abajo
  // dejaría un tope que nadie eligió y un producto nuevo más caro afuera.
  const step = bounds ? stepFor(bounds) : 1;
  const edges = bounds
    ? {
        min: Math.floor(bounds.min / step) * step,
        max: Math.ceil(bounds.max / step) * step,
      }
    : null;
  const toHandle = (v: number) =>
    v <= (edges?.min ?? 0) ? "" : v >= (edges?.max ?? 0) ? "" : String(v);
  const sliderValue = edges
    ? [
        Math.min(Math.max(toPesos(from) ?? edges.min, edges.min), edges.max),
        Math.min(Math.max(toPesos(to) ?? edges.max, edges.min), edges.max),
      ]
    : null;

  return (
    <div className="flex flex-col gap-2.5">
      <h3
        id="filtro-precio"
        className="text-caption font-medium tracking-wide text-ink-secondary uppercase"
      >
        Precio
      </h3>

      {/* Sin `<legend>`: dejaría al grupo fuera del recorrido por encabezados. */}
      {edges && sliderValue ? (
        <Slider
          min={edges.min}
          max={edges.max}
          step={step}
          minStepsBetweenThumbs={1}
          value={sliderValue}
          labels={["Precio mínimo", "Precio máximo"]}
          // Se filtra al soltar.
          onValueChange={([a, b]) => {
            clearTimeout(debounceTimer.current);
            setFrom(toHandle(a));
            setTo(toHandle(b));
          }}
          onValueCommit={([a, b]) => apply(toHandle(a), toHandle(b), true)}
        />
      ) : null}

      <form
        method="get"
        // Sin JavaScript, el envío vuelve a la misma categoría.
        action={shopPath(filters.section)}
        aria-labelledby="filtro-precio"
        className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          apply(from, to, true);
        }}
      >
        <HiddenFilterFields filters={filters} />
        <PriceField
          name="precioMin"
          label="Desde"
          hint={edges ? pesoFormat.format(edges.min) : ""}
          value={from}
          onValueChange={(v) => {
            setFrom(v);
            scheduleApply(v, to);
          }}
          onLeave={() => apply(from, to, true)}
        />
        <span aria-hidden className="text-body-sm text-ink-secondary">
          –
        </span>
        <PriceField
          name="precioMax"
          label="Hasta"
          hint={edges ? `${pesoFormat.format(edges.max)}+` : ""}
          value={to}
          onValueChange={(v) => {
            setTo(v);
            scheduleApply(from, v);
          }}
          onLeave={() => apply(from, to, true)}
        />
        {/* Sin ningún botón, Enter no envía un formulario de dos campos. */}
        <button type="submit" tabIndex={-1} aria-hidden className="sr-only">
          Aplicar
        </button>
      </form>
    </div>
  );
}

/** Los filtros vigentes como campos ocultos, para el envío sin JavaScript. */
function HiddenFilterFields({ filters }: { filters: ShopFilters }) {
  return (
    <>
      {filters.q ? <input type="hidden" name="q" value={filters.q} /> : null}
      {filters.category.map((slug) => (
        <input key={slug} type="hidden" name="categoria" value={slug} />
      ))}
      {filters.brand.map((slug) => (
        <input key={slug} type="hidden" name="marca" value={slug} />
      ))}
      {filters.color.map((slug) => (
        <input key={slug} type="hidden" name="color" value={slug} />
      ))}
      {filters.onSale ? <input type="hidden" name="oferta" value="1" /> : null}
      {filters.sort !== "relevancia" ? (
        <input type="hidden" name="orden" value={filters.sort} />
      ) : null}
    </>
  );
}

/**
 * Un borde del precio. La etiqueta no se ve a propósito (excepción a las
 * etiquetas visibles, anotada en PROGRESO.md); el lector sí la anuncia.
 */
function PriceField({
  name,
  label,
  hint,
  value,
  onValueChange,
  onLeave,
}: {
  name: string;
  label: string;
  hint: string;
  value: string;
  onValueChange: (value: string) => void;
  onLeave: () => void;
}) {
  return (
    <label className="relative block min-w-0">
      <span className="sr-only">{label}</span>
      <span
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-body-sm text-ink-secondary"
      >
        $
      </span>
      <input
        type="number"
        name={name}
        min={0}
        step={1}
        inputMode="numeric"
        value={value}
        placeholder={hint}
        onChange={(e) => onValueChange(e.target.value)}
        onBlur={onLeave}
        className={cn(
          "h-11 w-full rounded-pill border border-border bg-surface",
          // 16px en teléfono: con menos, iOS Safari amplía la página al enfocar.
          "pr-3 pl-7 text-body-sm max-md:text-body text-ink tabular-nums",
          "placeholder:text-ink-secondary",
          "focus-visible:shadow-focus focus-visible:outline-none",
          "[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
        )}
      />
    </label>
  );
}
