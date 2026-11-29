"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

/** El ancho de cada `<li>` del carrusel: el mismo de la grilla en cada tamaño. */
export const CAROUSEL_ITEM_WIDTH =
  "w-[42%] shrink-0 snap-start sm:w-[calc((100%-2rem)/3)] lg:w-[calc((100%-3rem)/4)]";

/**
 * Repetida a propósito de la galería: importarla metería la galería en el
 * paquete del carrito. La regla de `prefers-reduced-motion` de `globals.css`
 * no alcanza al `behavior` que se pasa por JavaScript.
 */
function scrollBehavior(): ScrollBehavior {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "instant"
    : "smooth";
}

/**
 * Una fila de tarjetas que se desliza: con el dedo en el teléfono, con
 * flechas desde `md`. Las tarjetas entran como `children` y siguen siendo de
 * servidor. `-my-3 py-3`, para que la pista no recorte la sombra.
 */
export function Carousel({ children }: { children: React.ReactNode }) {
  const trackRef = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  const measure = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    // Con zoom, `scrollLeft` llega con decimales y la punta nunca da exacta.
    const start = el.scrollLeft <= 1;
    const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;
    setEdges((p) => (p.start === start && p.end === end ? p : { start, end }));
  }, []);

  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);

  const move = (direction: 1 | -1) => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({
      left: direction * el.clientWidth,
      behavior: scrollBehavior(),
    });
  };

  return (
    <div className="relative">
      <ul
        ref={trackRef}
        onScroll={measure}
        className={cn(
          "-mx-4 -my-3 flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain px-4 py-3 scroll-px-4",
          "sm:-mx-6 sm:px-6 sm:scroll-px-6 lg:-mx-8 lg:px-8 lg:scroll-px-8",
          "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        )}
      >
        {children}
      </ul>

      <Arrow
        direction="anterior"
        available={!edges.start}
        onClick={() => move(-1)}
      />
      <Arrow
        direction="siguiente"
        available={!edges.end}
        onClick={() => move(1)}
      />
    </div>
  );
}

/** Mitad afuera de la pista: adentro taparía la foto de la primera tarjeta. */
function Arrow({
  direction,
  available,
  onClick,
}: {
  direction: "anterior" | "siguiente";
  available: boolean;
  onClick: () => void;
}) {
  const Icon = direction === "anterior" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!available}
      className={cn(
        "absolute top-1/2 hidden size-10 -translate-y-1/2 items-center justify-center md:flex",
        "rounded-pill bg-surface text-ink-secondary shadow-md",
        "transition-[color,opacity] duration-150 hover:text-ink",
        "disabled:pointer-events-none disabled:opacity-0",
        direction === "anterior"
          ? "left-0 -translate-x-1/2"
          : "right-0 translate-x-1/2",
      )}
    >
      <Icon aria-hidden className="size-5" />
      <span className="sr-only">
        {direction === "anterior" ? "Productos anteriores" : "Más productos"}
      </span>
    </button>
  );
}
