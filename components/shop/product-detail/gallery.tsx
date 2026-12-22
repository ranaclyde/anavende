"use client";

import Image from "next/image";
import { useState, type RefObject } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { photoArrival } from "@/components/shop/traveling-photo";
import { Thumbnails, PhotoViewer } from "@/components/ui/photo-viewer";
import { cn } from "@/lib/utils";
import type { DetailVariant } from "@/modules/catalog/products/product-detail";

// Las miniaturas se dibujan siempre, aun con una sola foto: si la columna
// apareciera y desapareciera al cambiar de color, la foto se correría.

type GalleryImages = DetailVariant["images"];

// Los casilleros que entran al alto de la foto en el escritorio más angosto
// (1024px). Con más fotos, el último dice «+N» y abre el visor.
const THUMBNAIL_SLOTS = 6;

/**
 * La regla de `prefers-reduced-motion` de `globals.css` apaga `scroll-behavior`
 * de CSS, no el `behavior: "smooth"` que se pasa por JavaScript.
 */
export function scrollBehavior(): ScrollBehavior {
  return typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "instant"
    : "smooth";
}

export function Gallery({
  images,
  index,
  alt,
  color,
  trackRef,
  onScroll,
  onSelect,
  transitionSlug,
}: {
  images: GalleryImages;
  index: number;
  alt: string;
  color: string | null;
  trackRef: RefObject<HTMLUListElement | null>;
  onScroll: (i: number) => void;
  onSelect: (i: number) => void;
  /** El slug, para recibir en la primera foto la que viene de la tarjeta. */
  transitionSlug: string;
}) {
  const [viewerOpen, setViewerOpen] = useState(false);
  const current = Math.min(index, Math.max(0, images.length - 1));

  if (images.length === 0) {
    return (
      <div className="flex aspect-square items-center justify-center rounded-card bg-surface shadow-md">
        <p className="text-body-sm text-ink-secondary">
          Todavía no cargamos las fotos de este producto.
        </p>
      </div>
    );
  }

  const description = color ? `${alt}, ${color.toLowerCase()}` : alt;

  return (
    <div className="flex flex-col gap-3 md:flex-row md:gap-4">
      {/* Primera en el DOM: sin `flex-row-reverse`, que desacomoda el teclado. */}
      <Thumbnails
        images={images}
        current={current}
        description={description}
        onSelect={onSelect}
        limit={THUMBNAIL_SLOTS}
        onMore={(i) => {
          onSelect(i);
          setViewerOpen(true);
        }}
      />

      <div className="relative min-w-0 flex-1">
        <ul
          ref={trackRef}
          // En el teléfono la pista es la única forma de llegar a la segunda
          // foto con el teclado: los puntos son `aria-hidden`.
          tabIndex={0}
          aria-label={`Fotos de ${description}`}
          // Sin `overscroll-x-contain`, el final de la tira arrastra la página.
          className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-card bg-surface shadow-md [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          onScroll={(e) => {
            const el = e.currentTarget;
            const i = Math.round(el.scrollLeft / el.clientWidth);
            if (i !== index) onScroll(i);
          }}
        >
          {images.map((img, i) => {
            // El radio también acá: la foto que viaja se dibuja sin la pista.
            const photo = (
              <div className="relative aspect-square overflow-hidden rounded-card">
                <Image
                  src={img.large}
                  alt={
                    img.alt ?? `${description} (${i + 1} de ${images.length})`
                  }
                  fill
                  sizes="(min-width: 1024px) 55vw, 100vw"
                  // La primera es el LCP (TECHNICAL-SPEC §20). `fetchPriority`
                  // y no `preload`: React ya precarga toda imagen no diferida,
                  // y esto le pasa la prioridad alta a esa precarga.
                  loading={i === 0 ? "eager" : undefined}
                  fetchPriority={i === 0 ? "high" : undefined}
                  className="object-contain"
                />
              </div>
            );
            return (
              <li key={img.large} className="w-full shrink-0 snap-center">
                {i === 0 ? (
                  <div {...photoArrival(transitionSlug)}>{photo}</div>
                ) : (
                  photo
                )}
              </li>
            );
          })}
        </ul>

        {/*
          Solo en escritorio: en el teléfono el navegador ya amplía con los
          dedos. Un `<button>` para que entre en el recorrido de teclado.
        */}
        <button
          type="button"
          onClick={() => setViewerOpen(true)}
          className="absolute inset-0 hidden cursor-zoom-in rounded-card md:block"
        >
          <span className="sr-only">Ver la foto en grande</span>
        </button>

        {images.length > 1 ? (
          <>
            <Arrow
              direction="anterior"
              available={current > 0}
              onClick={() => onSelect(current - 1)}
            />
            <Arrow
              direction="siguiente"
              available={current < images.length - 1}
              onClick={() => onSelect(current + 1)}
            />
          </>
        ) : null}

        {/* La fila se dibuja siempre, aun vacía, igual que las miniaturas. */}
        <div
          aria-hidden
          className="flex h-1.5 justify-center gap-1.5 pt-3 md:hidden"
        >
          {images.length > 1
            ? images.map((img, i) => (
                <span
                  key={img.large}
                  className={cn(
                    "size-1.5 rounded-full transition-colors duration-150",
                    i === current ? "bg-brand" : "bg-border-strong",
                  )}
                />
              ))
            : null}
        </div>
      </div>

      <PhotoViewer
        images={images}
        current={current}
        description={description}
        open={viewerOpen}
        onOpenChange={setViewerOpen}
        onSelect={onSelect}
      />
    </div>
  );
}

/**
 * Se apagan en las puntas en vez de dar la vuelta: con encastre, saltar de la
 * última a la primera arrastra la pista entera y se ve como un error.
 */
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
        "rounded-pill bg-surface/92 text-ink-secondary shadow-md",
        "transition-colors duration-150 hover:text-ink",
        "disabled:cursor-not-allowed disabled:opacity-0",
        direction === "anterior" ? "left-3" : "right-3",
      )}
    >
      <Icon aria-hidden className="size-5" />
      <span className="sr-only">
        {direction === "anterior" ? "Foto anterior" : "Foto siguiente"}
      </span>
    </button>
  );
}
