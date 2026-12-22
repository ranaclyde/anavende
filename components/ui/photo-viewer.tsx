"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** El visor de fotos en grande (DR §6.8), compartido por la ficha y el panel. */

type ViewerPhoto = {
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
 * De la ficha (columna) y del visor (`strip`, tira horizontal). En la ficha se
 * dibuja aunque haya una sola foto (ver `Gallery`).
 *
 * Con `limit`, si hay más fotos que casilleros, el último casillero no es una
 * miniatura: muestra «+N» sobre la foto que sigue y llama a `onMore` con su
 * índice. Así la columna nunca pasa del alto de la foto.
 */
export function Thumbnails({
  images,
  current,
  description,
  onSelect,
  strip,
  limit,
  onMore,
}: {
  images: readonly ViewerPhoto[];
  current: number;
  description: string;
  onSelect: (i: number) => void;
  strip?: boolean;
  limit?: number;
  onMore?: (i: number) => void;
}) {
  const listRef = useRef<HTMLUListElement>(null);

  // La tira puede no entrar a lo ancho: la elegida se trae a la vista, sea
  // por clic, por flecha o por teclado. `scrollTo` y no `scrollIntoView`, que
  // también movería lo que está detrás del diálogo.
  useEffect(() => {
    const list = listRef.current;
    if (!strip || !list) return;
    const item = list.children[current] as HTMLElement | undefined;
    if (!item) return;
    // `relative` en la lista: así `offsetLeft` se mide desde ella y no
    // depende de cuánto se desplazó.
    const left = item.offsetLeft;
    const right = left + item.offsetWidth;
    if (left < list.scrollLeft) {
      list.scrollTo({ left: left - 8, behavior: scrollBehavior() });
    } else if (right > list.scrollLeft + list.clientWidth) {
      list.scrollTo({
        left: right - list.clientWidth + 8,
        behavior: scrollBehavior(),
      });
    }
  }, [strip, current]);

  const overflow =
    limit !== undefined && images.length > limit ? limit - 1 : null;
  const shown = overflow === null ? images : images.slice(0, overflow);

  return (
    <ul
      ref={listRef}
      className={cn(
        "shrink-0 gap-2",
        strip
          ? // `p-1`: el anillo de la elegida sale de la caja y el desborde lo cortaría.
            "relative flex max-w-full overflow-x-auto p-1 [scrollbar-width:thin]"
          : "hidden flex-col md:flex",
      )}
    >
      {shown.map((img, i) => (
        <li key={img.large} className="shrink-0">
          <button
            type="button"
            onClick={() => onSelect(i)}
            aria-current={i === current ? "true" : undefined}
            className={tileClass(i === current, { onDark: strip })}
          >
            <Image
              src={img.thumbnail}
              alt=""
              fill
              sizes="64px"
              className="object-contain"
            />
            <span className="sr-only">
              Ver la foto {i + 1} de {description}
            </span>
          </button>
        </li>
      ))}
      {overflow !== null ? (
        <li className="shrink-0">
          <button
            type="button"
            onClick={() => onMore?.(overflow)}
            aria-current={current >= overflow ? "true" : undefined}
            // Sin la opacidad de las demás: el «+N» tiene que leerse.
            className={tileClass(current >= overflow, { dim: false })}
          >
            <Image
              src={images[overflow].thumbnail}
              alt=""
              fill
              sizes="64px"
              className="scale-110 object-contain blur-[2px]"
            />
            <span
              aria-hidden
              className="absolute inset-0 grid place-items-center bg-surface/70 text-body font-semibold text-ink"
            >
              +{images.length - overflow}
            </span>
            <span className="sr-only">
              Ver las {images.length} fotos de {description} en grande
            </span>
          </button>
        </li>
      ) : null}
    </ul>
  );
}

function tileClass(
  selected: boolean,
  { dim = true, onDark = false }: { dim?: boolean; onDark?: boolean } = {},
): string {
  return cn(
    // El borde no es decorativo: una foto de fondo blanco sobre superficie
    // blanca no se ve.
    "relative block size-16 overflow-hidden rounded-panel-image",
    "border border-border bg-surface transition-shadow duration-150",
    selected
      ? // Sobre el velo del visor, el burdeos no se distingue del negro.
        onDark
        ? "ring-2 ring-white ring-offset-2 ring-offset-black"
        : "ring-2 ring-brand ring-offset-2 ring-offset-canvas"
      : dim && "opacity-70 hover:opacity-100",
  );
}

/**
 * La regla de `prefers-reduced-motion` de `globals.css` apaga `scroll-behavior`
 * de CSS, no el `behavior: "smooth"` que se pasa por JavaScript.
 */
function scrollBehavior(): ScrollBehavior {
  return prefersReducedMotion() ? "instant" : "smooth";
}

type Dimensions = { w: number; h: number };

// Las medidas del visor, en px, para encuadrar la foto sin medirla (ver abajo).
// Tienen que coincidir con las clases de cada franja.
const DIALOG_MARGIN = 32; // `calc(100dvh-2rem)`
const TOP_BAND = 56; // `h-14`
const STRIP_BAND = 96; // `h-24`
const SIDE_PADDING = 24; // `px-6`
const ARROW = 56; // `size-14`
const GAP = 24; // `gap-6`
const NARROW = 640; // `sm`
const NARROW_PADDING = 8; // `max-sm:px-2`
const MIN_FIT = 80;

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
  // El tamaño de cada foto ya descargada, para encuadrar la siguiente sin
  // esperar a que cargue: si no, el marco queda vacío un instante al cambiar.
  const knownSizes = useRef(new Map<string, Dimensions>());
  // Las que ya se pidieron: el panel pasa un arreglo nuevo en cada render y,
  // sin esto, cada movimiento del mouse con zoom las volvería a pedir.
  const requested = useRef(new Set<string>());

  // Con el visor abierto se descargan las fotos del color (diez como mucho),
  // así pasar a la siguiente no espera a la red.
  useEffect(() => {
    if (!open) return;
    for (const photo of images) {
      if (requested.current.has(photo.large)) continue;
      requested.current.add(photo.large);
      const loader = new window.Image();
      loader.onload = () =>
        knownSizes.current.set(photo.large, {
          w: loader.naturalWidth,
          h: loader.naturalHeight,
        });
      loader.src = photo.large;
    }
  }, [open, images]);
  const frameRef = useRef<HTMLDivElement>(null);

  const img = images[Math.min(current, images.length - 1)] as
    ViewerPhoto | undefined;

  const several = images.length > 1;

  // En el teléfono (el panel abre el visor en cualquier ancho) las flechas
  // van sobre la foto: a los costados le sacarían la mitad del ancho.
  const narrow = viewport.w < NARROW;

  // Se calcula y no se mide: medir obligaría a pintar un cuadro con la foto
  // en el lugar equivocado. Lo que se resta es el margen del diálogo, la
  // franja del contador, la de la tira o su espacio, y las flechas. El piso
  // evita una escala de cero o negativa en una ventana diminuta.
  const fitArea = {
    w: Math.max(
      MIN_FIT,
      viewport.w -
        DIALOG_MARGIN -
        (narrow
          ? NARROW_PADDING * 2
          : SIDE_PADDING * 2 + (several ? (ARROW + GAP) * 2 : 0)),
    ),
    h: Math.max(
      MIN_FIT,
      viewport.h - DIALOG_MARGIN - TOP_BAND - (several ? STRIP_BAND : TOP_BAND),
    ),
  };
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
    // Sin esto, la nueva se encuadraría con la escala de la anterior. Sin
    // apagar la transición del zoom, la nueva se animaría desde la anterior.
    setNaturalSize(knownSizes.current.get(images[i].large) ?? null);
    setAnimating(false);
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
        // Sin caja: la foto va sobre el velo, que se oscurece casi del todo.
        // Una caja blanca de toda la pantalla dejaba la foto flotando.
        className="h-[calc(100dvh-2rem)] max-h-none w-[calc(100vw-2rem)] max-w-none gap-0 overflow-hidden rounded-none bg-transparent p-0 shadow-none admin:p-0"
        overlayClassName="bg-black/90 backdrop-blur-sm"
        // El foco de siempre es oscuro en el panel oscuro y no se vería
        // sobre el velo: acá, un anillo blanco con un borde negro.
        style={
          {
            "--shadow-focus": "0 0 0 2px #000, 0 0 0 4px #fff",
          } as React.CSSProperties
        }
        closeClassName="top-0 right-1 size-14 text-white/85 hover:bg-white/15 hover:text-white [&_svg]:size-7"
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
          className="flex h-full w-full flex-col items-center"
        >
          {/* El título del diálogo ya lo anuncia: esto es solo para la vista. */}
          <p
            aria-hidden
            className="flex h-14 shrink-0 items-center text-body-sm text-white tabular-nums"
          >
            {several ? `${current + 1} de ${images.length}` : null}
          </p>

          <div className="relative flex min-h-0 w-full flex-1 items-center justify-center gap-6 px-6 max-sm:px-2">
            {several ? (
              <ViewerButton
                direction="anterior"
                available={current > 0}
                onClick={() => goTo(current - 1)}
              />
            ) : null}

            <div
              ref={frameRef}
              onClick={toggleZoom}
              onMouseMove={panAround}
              style={fitted ? { width: fitted.w, height: fitted.h } : undefined}
              className={cn(
                "relative shrink-0 overflow-hidden rounded-image bg-surface",
                fitted ? "" : "max-h-[65dvh] max-w-[72vw]",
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
                // Un elemento por foto: con el mismo, el navegador sigue
                // pintando la anterior hasta decodificar la nueva, y la
                // estira al tamaño de esta.
                key={img.large}
                src={img.large}
                alt={img.alt ?? description}
                onLoad={(e) => {
                  const size = {
                    w: e.currentTarget.naturalWidth,
                    h: e.currentTarget.naturalHeight,
                  };
                  knownSizes.current.set(img.large, size);
                  setNaturalSize(size);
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
                  naturalSize ? "" : "max-h-[65dvh] max-w-[72vw]",
                  animating
                    ? "transition-transform duration-200 ease-[cubic-bezier(0.4,0,0.2,1)]"
                    : "",
                )}
              />
            </div>

            {several ? (
              <ViewerButton
                direction="siguiente"
                available={current < images.length - 1}
                onClick={() => goTo(current + 1)}
              />
            ) : null}
          </div>

          {several ? (
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex h-24 max-w-full shrink-0 items-center px-6"
            >
              <Thumbnails
                strip
                images={images}
                current={current}
                description={description}
                onSelect={goTo}
              />
            </div>
          ) : (
            <div className="h-14 shrink-0" />
          )}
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
  // El envoltorio frena el clic: una flecha apagada no corre su `onClick`,
  // y el clic llegaría al fondo, que cierra el visor.
  return (
    <span
      onClick={(e) => e.stopPropagation()}
      className={cn(
        "shrink-0",
        "max-sm:absolute max-sm:top-1/2 max-sm:z-10 max-sm:-translate-y-1/2",
        direction === "anterior" ? "max-sm:left-4" : "max-sm:right-4",
      )}
    >
      <button
        type="button"
        onClick={onClick}
        disabled={!available}
        className={cn(
          // Grandes a propósito: un toque que no acierta cae en el fondo, y
          // el fondo cierra el visor.
          "flex size-14 shrink-0 items-center justify-center rounded-pill",
          "border border-border bg-surface text-ink-secondary",
          "transition-colors duration-150 hover:text-ink",
          "disabled:cursor-not-allowed disabled:opacity-40",
        )}
      >
        <Icon aria-hidden className="size-7" />
        <span className="sr-only">
          {direction === "anterior" ? "Foto anterior" : "Foto siguiente"}
        </span>
      </button>
    </span>
  );
}
