"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** El visor de fotos en grande (DR §6.8), compartido por la ficha y el panel. */

export type ViewerPhoto = {
  /** La versión `detail` (1400px, §9.2): el zoom 1:1 mira este archivo. */
  large: string;
  /** La versión `thumb` (200px), para la tira de miniaturas. */
  thumbnail: string;
  /** Lo que escribió la vendedora, o `null`: el visor completa el resto. */
  alt: string | null;
};

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * De la ficha y del visor (`compacta`). En la ficha se dibuja aunque haya una
 * sola foto (ver `Galeria`).
 */
export function Thumbnails({
  images,
  current,
  description,
  onSelect,
  compact,
}: {
  images: readonly ViewerPhoto[];
  current: number;
  description: string;
  onSelect: (i: number) => void;
  compact?: boolean;
}) {
  return (
    <ul
      className={cn(
        "shrink-0 flex-col gap-2",
        compact ? "flex" : "hidden md:flex",
      )}
    >
      {images.map((img, i) => (
        <li key={img.large}>
          <button
            type="button"
            onClick={() => onSelect(i)}
            aria-current={i === current ? "true" : undefined}
            className={cn(
              // El borde no es decorativo: una foto de fondo blanco sobre
              // superficie blanca no se ve.
              "relative block overflow-hidden rounded-panel-image",
              "border border-border bg-surface transition-shadow duration-150",
              compact ? "size-12" : "size-16",
              i === current
                ? "ring-2 ring-brand ring-offset-2 ring-offset-canvas"
                : "opacity-70 hover:opacity-100",
            )}
          >
            <Image
              src={img.thumbnail}
              alt=""
              fill
              sizes={compact ? "48px" : "64px"}
              className="object-contain"
            />
            <span className="sr-only">
              Ver la foto {i + 1} de {description}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

type Dimensions = { w: number; h: number };

/**
 * Dos niveles: encuadrada y a tamaño real, recorrible con el mouse. La foto
 * está siempre a su tamaño natural y `transform` la encoge o la corre: con la
 * misma estructura en los dos estados, el navegador interpola sin salto y la
 * foto no se ve borrosa al ampliar.
 *
 * Es un `<img>` y no `next/image` (TS, la única excepción): el zoom depende
 * del ancho real del archivo, y el optimizador elige otro.
 */
export function PhotoViewer({
  images,
  current,
  description,
  open,
  onOpenChange,
  onSelect,
}: {
  images: readonly ViewerPhoto[];
  current: number;
  description: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSelect: (i: number) => void;
}) {
  const [naturalSize, setNaturalSize] = useState<Dimensions | null>(null);
  const [viewport, setViewport] = useState<Dimensions>({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(false);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [animating, setAnimating] = useState(false);
  const frameRef = useRef<HTMLDivElement>(null);

  const img = images[Math.min(current, images.length - 1)] as
    ViewerPhoto | undefined;

  // Se calcula y no se mide: medir obligaría a pintar un cuadro con la foto
  // en el lugar equivocado.
  const fitArea = { w: viewport.w * 0.72, h: viewport.h * 0.8 };
  const scale =
    naturalSize && viewport.w
      ? Math.min(fitArea.w / naturalSize.w, fitArea.h / naturalSize.h, 1)
      : 1;
  const fitted: Dimensions | null = naturalSize
    ? {
        w: Math.round(naturalSize.w * scale),
        h: Math.round(naturalSize.h * scale),
      }
    : null;

  // Si ya entra a 1:1 no hay nada que ampliar, y el cursor no debe prometerlo.
  const zoomable = scale < 0.98;

  function measureWindow() {
    setViewport({ w: window.innerWidth, h: window.innerHeight });
  }

  function panFor(e: React.MouseEvent, natSize: Dimensions, fit: Dimensions) {
    const rect = frameRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    return { x: -(natSize.w - fit.w) * px, y: -(natSize.h - fit.h) * py };
  }

  function toggleZoom(e: React.MouseEvent) {
    e.stopPropagation();
    if (!zoomable || !naturalSize || !fitted) return;
    setAnimating(!prefersReducedMotion());
    if (zoom) {
      setZoom(false);
      setPan({ x: 0, y: 0 });
      return;
    }
    // Entra centrado donde se hizo clic.
    setPan(panFor(e, naturalSize, fitted));
    setZoom(true);
  }

  function panAround(e: React.MouseEvent) {
    if (!zoom || !naturalSize || !fitted) return;
    // Sin transición mientras se recorre: con ella la foto persigue al mouse.
    setAnimating(false);
    setPan(panFor(e, naturalSize, fitted));
  }

  function goTo(i: number) {
    if (i < 0 || i > images.length - 1) return;
    // Sin esto, la nueva se encuadraría con la escala de la anterior.
    setNaturalSize(null);
    setZoom(false);
    setPan({ x: 0, y: 0 });
    onSelect(i);
  }

  // Pasa con un color recién agregado; el JSX lee `img` aunque esté cerrado.
  if (!img) return null;

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v);
        if (v) {
          measureWindow();
        } else {
          setZoom(false);
          setPan({ x: 0, y: 0 });
          setNaturalSize(null);
        }
      }}
    >
      <DialogContent
        closeLabel="Cerrar la galería"
        // `max-h-none`: el tope de alto del diálogo achicaría la galería.
        className="h-[calc(100dvh-2rem)] max-h-none w-[calc(100vw-2rem)] max-w-none gap-0 overflow-hidden p-0"
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") goTo(current - 1);
          if (e.key === "ArrowRight") goTo(current + 1);
        }}
      >
        <DialogTitle className="sr-only">
          {description} — foto {current + 1} de {images.length}
        </DialogTitle>

        {/* Clic fuera de un control cierra: el modal ocupa la pantalla y
            si no la única salida sería la cruz. */}
        <div
          onClick={() => onOpenChange(false)}
          className="relative flex h-full w-full items-center justify-center"
        >
          {images.length > 1 ? (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute top-1/2 left-4 -translate-y-1/2"
            >
              <Thumbnails
                compact
                images={images}
                current={current}
                description={description}
                onSelect={goTo}
              />
            </div>
          ) : null}

          <div
            ref={frameRef}
            onClick={toggleZoom}
            onMouseMove={panAround}
            style={fitted ? { width: fitted.w, height: fitted.h } : undefined}
            className={cn(
              "relative overflow-hidden rounded-image bg-surface",
              fitted ? "" : "max-h-[80dvh] max-w-[72vw]",
              zoom
                ? "cursor-zoom-out"
                : zoomable
                  ? "cursor-zoom-in"
                  : "cursor-default",
            )}
          >
            {/* `<img>` a propósito: ver el comentario del componente. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={img.large}
              alt={img.alt ?? description}
              onLoad={(e) => {
                setNaturalSize({
                  w: e.currentTarget.naturalWidth,
                  h: e.currentTarget.naturalHeight,
                });
                measureWindow();
              }}
              style={
                naturalSize
                  ? {
                      width: naturalSize.w,
                      height: naturalSize.h,
                      transformOrigin: "0 0",
                      transform: zoom
                        ? `translate(${pan.x}px, ${pan.y}px) scale(1)`
                        : `translate(0px, 0px) scale(${scale})`,
                    }
                  : undefined
              }
              className={cn(
                "block max-w-none",
                naturalSize ? "" : "max-h-[80dvh] max-w-[72vw]",
                animating
                  ? "transition-transform duration-200 ease-[cubic-bezier(0.4,0,0.2,1)]"
                  : "",
              )}
            />
          </div>

          {images.length > 1 ? (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute right-6 bottom-6 flex gap-2"
            >
              <ViewerButton
                direction="anterior"
                available={current > 0}
                onClick={() => goTo(current - 1)}
              />
              <ViewerButton
                direction="siguiente"
                available={current < images.length - 1}
                onClick={() => goTo(current + 1)}
              />
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ViewerButton({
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
        "flex size-10 items-center justify-center rounded-pill",
        "border border-border bg-surface text-ink-secondary",
        "transition-colors duration-150 hover:text-ink",
        "disabled:cursor-not-allowed disabled:opacity-40",
      )}
    >
      <Icon aria-hidden className="size-5" />
      <span className="sr-only">
        {direction === "anterior" ? "Foto anterior" : "Foto siguiente"}
      </span>
    </button>
  );
}
