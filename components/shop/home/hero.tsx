"use client";

import { ArrowUpRight, Pause, Play } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { HeroLogo } from "./hero-logo";
import { cn } from "@/lib/utils";

// El diseño está en DESIGN-REFERENCE §7.1 y el movimiento en TECHNICAL-SPEC §10.5.

export type HeroCategoryItem = {
  name: string;
  href: string;
  /** En `-card`. */
  imageUrl: string | null;
  quantity: number;
};

const WORD_MS = 3500;
const TECHNOLOGY_MS = 7000;

/** Los 700 de Tailwind: texto blanco en AA, y sin rojos ni rosas (DR §3.1). */
const VIVID_COLORS = [
  "#c2410c",
  "#1d4ed8",
  "#15803d",
  "#7e22ce",
  "#b45309",
  "#0f766e",
  "#0369a1",
];

/** Velocidad en px por segundo. */
const STRIPS = [
  { direction: 1, speed: 26 },
  { direction: -1, speed: 32 },
  { direction: 1, speed: 22 },
] as const;

/** Por debajo de esto, una tira se queda corta y dejaría un hueco. */
const MIN_PER_STRIP = 8;

/**
 * Solo la primera letra va en minúscula, para no romper siglas: «los hubs
 * USB». Una categoría femenina sin -as necesitaría el artículo como dato.
 */
function withArticle(category: string): string {
  const word =
    category.charAt(0).toLocaleLowerCase("es-AR") + category.slice(1);
  return `${/as$/i.test(word) ? "las" : "los"} ${word}`;
}

function productCount(n: number) {
  return `${n} ${n === 1 ? "producto" : "productos"}`;
}

type StripPiece = { category: number; photo: string | null };

/**
 * Cada tira arranca en otro tercio de la lista, para que la misma categoría
 * no quede a la misma altura en dos tiras.
 */
function buildStrips(categories: HeroCategoryItem[]): StripPiece[][] {
  const list: StripPiece[] = categories.flatMap((c, i) =>
    c.imageUrl
      ? [
          { category: i, photo: c.imageUrl },
          { category: i, photo: null },
        ]
      : [{ category: i, photo: null }],
  );
  if (list.length === 0) return [];
  return STRIPS.map((_, t) => {
    const start = Math.round((t * list.length) / STRIPS.length);
    const length =
      Math.ceil(Math.max(MIN_PER_STRIP, list.length) / list.length) *
      list.length;
    return Array.from({ length }, (_, k) => list[(start + k) % list.length]);
  });
}

/**
 * Mueve cada `[data-cinta]` con `transform`, sin pasar por React. La cinta
 * tiene dos copias iguales, y el corrimiento da la vuelta al largo de una.
 */
function useStrips(
  stripsRef: React.RefObject<HTMLDivElement | null>,
  running: boolean,
) {
  const runningRef = useRef(running);
  useEffect(() => {
    runningRef.current = running;
  }, [running]);

  useEffect(() => {
    const root = stripsRef.current;
    if (!root) return;
    const vertical = window.matchMedia("(min-width: 1024px)");
    const strips = [...root.querySelectorAll<HTMLElement>("[data-tira]")].map(
      (strip, i) => ({
        strip,
        belt: strip.querySelector<HTMLElement>("[data-cinta]")!,
        copy: strip.querySelector<HTMLElement>("[data-copia]")!,
        step: STRIPS[i].direction * STRIPS[i].speed,
        offset: 0,
        speed: 0,
        hovering: false,
      }),
    );
    const drag = {
      strip: null as (typeof strips)[number] | null,
      lastPosition: 0,
      lastTime: 0,
      moved: 0,
    };
    let visible = true;
    let lastTick = performance.now();
    let frameId = 0;

    const length = (t: (typeof strips)[number]) =>
      vertical.matches ? t.copy.offsetHeight : t.copy.offsetWidth;
    const position = (e: PointerEvent) =>
      vertical.matches ? e.clientY : e.clientX;

    const paint = () => {
      for (const t of strips) {
        const l = length(t);
        if (!l) continue;
        t.offset = ((t.offset % l) + l) % l;
        t.belt.style.transform = vertical.matches
          ? `translate3d(0, ${(-t.offset).toFixed(1)}px, 0)`
          : `translate3d(${(-t.offset).toFixed(1)}px, 0, 0)`;
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTick) / 1000);
      lastTick = now;
      for (const t of strips) {
        if (drag.strip === t) continue;
        const meta = runningRef.current && !t.hovering ? t.step : 0;
        t.speed += (meta - t.speed) * Math.min(1, dt * 2.2);
        t.offset += t.speed * dt;
      }
      if (visible) paint();
      frameId = requestAnimationFrame(tick);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      // Con el dedo, arrastrar en vertical es bajar la página: es del navegador.
      if (vertical.matches && e.pointerType === "touch") return;
      const t = strips.find((x) => x.strip.contains(e.target as Node));
      if (!t) return;
      drag.strip = t;
      drag.lastPosition = position(e);
      drag.lastTime = performance.now();
      drag.moved = 0;
      t.speed = 0;
    };
    const onPointerMove = (e: PointerEvent) => {
      const t = drag.strip;
      if (!t) return;
      const d = position(e) - drag.lastPosition;
      const now = performance.now();
      const dt = Math.max(1, now - drag.lastTime) / 1000;
      t.offset -= d;
      t.speed = t.speed * 0.6 + (-d / dt) * 0.4;
      drag.moved += Math.abs(d);
      drag.lastPosition = position(e);
      drag.lastTime = now;
    };
    const onPointerUp = () => {
      const t = drag.strip;
      if (!t) return;
      drag.strip = null;
      // Si se quedó quieto antes de soltar, no hay envión.
      if (performance.now() - drag.lastTime > 80) t.speed = 0;
      t.speed = Math.max(-2400, Math.min(2400, t.speed));
    };
    const onClick = (e: MouseEvent) => {
      if (drag.moved > 6) {
        e.preventDefault();
        e.stopPropagation();
        drag.moved = 0;
      }
    };
    const setHovering = (t: (typeof strips)[number], value: boolean) => () => {
      t.hovering = value;
    };
    const hasMouse = window.matchMedia("(pointer: fine)").matches;
    const listeners = strips.map((t) => ({
      t,
      onEnter: setHovering(t, true),
      onLeave: setHovering(t, false),
    }));
    if (hasMouse)
      for (const { t, onEnter, onLeave } of listeners) {
        t.strip.addEventListener("mouseenter", onEnter);
        t.strip.addEventListener("mouseleave", onLeave);
      }
    // De columnas a filas el largo es otro: se arranca de cero.
    const onLayoutChange = () => {
      for (const t of strips) {
        t.offset = 0;
        t.belt.style.transform = "";
      }
    };

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    observer.observe(root);
    root.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    root.addEventListener("click", onClick, true);
    vertical.addEventListener("change", onLayoutChange);
    frameId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
      root.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      root.removeEventListener("click", onClick, true);
      vertical.removeEventListener("change", onLayoutChange);
      for (const { t, onEnter, onLeave } of listeners) {
        t.strip.removeEventListener("mouseenter", onEnter);
        t.strip.removeEventListener("mouseleave", onLeave);
      }
    };
  }, [stripsRef]);
}

export function HomeHero({
  categories,
  chips,
  children,
}: {
  /** Las del día, ya sorteadas. */
  categories: HeroCategoryItem[];
  /** Aparte del texto porque en el teléfono van debajo de las fotos. */
  chips?: ReactNode;
  /** El buscador y la aclaración. */
  children: ReactNode;
}) {
  /** De 0 a `categorias.length`; el último es «la tecnología». */
  const [index, setIndex] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  /** Con el botón de pausa. */
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(true);
  const rootRef = useRef<HTMLElement>(null);
  const stripsRef = useRef<HTMLDivElement>(null);

  // Escuchado y no leído una vez: si cambia la preferencia con la pestaña
  // abierta, el movimiento para ahí mismo.
  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const read = () => setReducedMotion(mediaQuery.matches);
    read();
    mediaQuery.addEventListener("change", read);
    return () => mediaQuery.removeEventListener("change", read);
  }, []);

  useEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) =>
      setInView(entry.isIntersecting),
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const total = categories.length;
  useEffect(() => {
    if (reducedMotion || paused || !inView || total === 0) return;
    const timer = setTimeout(
      () => setIndex((n) => (n + 1) % (total + 1)),
      index >= total ? TECHNOLOGY_MS : WORD_MS,
    );
    return () => clearTimeout(timer);
  }, [reducedMotion, paused, inView, total, index]);

  const rotating = !reducedMotion && total > 0;
  /** La categoría que nombra la palabra, o -1 con «la tecnología». */
  const current = rotating && index < total ? index : -1;
  const word =
    current >= 0 ? withArticle(categories[current].name) : "la tecnología";
  const words = [
    ...categories.map((c) => withArticle(c.name)),
    "la tecnología",
  ];

  const strips = buildStrips(categories);
  useStrips(stripsRef, !reducedMotion && !paused);

  return (
    <section
      ref={rootRef}
      aria-label="Presentación"
      className="relative w-full overflow-hidden bg-canvas"
    >
      <div
        className={cn(
          // Mínimo 0: si no, la grilla toma el largo de las tiras, miles de píxeles.
          "mx-auto grid max-w-shop grid-cols-[minmax(0,1fr)] gap-8 px-4 py-8 sm:px-6 lg:px-8",
          strips.length > 0
            ? "lg:h-[628px] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:grid-rows-[minmax(0,1fr)_auto_auto_minmax(0,1fr)] lg:gap-x-14 lg:gap-y-6 lg:py-8"
            : "lg:py-16",
        )}
      >
        <div className="relative z-10 flex flex-col items-start gap-6 lg:col-start-1 lg:row-start-2">
          {/* El nombre lo lee el lector de pantalla del `sr-only`. */}
          <h1 className="flex flex-col items-start gap-5">
            <HeroLogo />
            <span className="sr-only">AnaVende</span>
            {/* El lector oye la forma canónica una vez, no cada rotación. */}
            <span className="sr-only">: vos elegís la tecnología.</span>
            <span aria-hidden className="block text-hero text-ink">
              <span className="block">Vos elegís</span>
              {/*
                Todas apiladas e invisibles en la misma celda: el título mide
                lo de la más larga y lo de abajo no salta con cada cambio.
              */}
              <span className="grid">
                {rotating
                  ? words.map((p, i) => (
                      <span
                        key={i}
                        className="invisible col-start-1 row-start-1 text-balance"
                      >
                        {p}.
                      </span>
                    ))
                  : null}
                <span
                  key={word}
                  className={cn(
                    "col-start-1 row-start-1 text-balance",
                    rotating && "motion-safe:animate-palabra",
                  )}
                >
                  {word}.
                </span>
              </span>
            </span>
          </h1>
          {children}
        </div>

        {strips.length > 0 ? (
          <div className="relative -mx-4 sm:-mx-6 lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:mx-0 lg:h-full">
            <div
              ref={stripsRef}
              // Decorativas: las categorías están en los chips. El botón de
              // pausa va afuera: adentro de un `aria-hidden` no se podría usar.
              aria-hidden
              className="relative flex flex-col gap-2.5 select-none sm:gap-3 lg:grid lg:h-full lg:grid-cols-3 lg:grid-rows-[minmax(0,1fr)] lg:[mask-image:linear-gradient(180deg,transparent,#000_7%,#000_90%,transparent)]"
            >
              {strips.map((pieces, t) => (
                <div
                  key={t}
                  data-tira
                  className={cn(
                    "relative min-w-0 cursor-grab touch-pan-y overflow-hidden active:cursor-grabbing lg:touch-auto",
                    t === 2 && "max-lg:hidden",
                  )}
                >
                  <div data-cinta className="flex w-max lg:w-full lg:flex-col">
                    {/* Dos veces la misma tira: al dar la vuelta, empalma. */}
                    {[0, 1].map((copyIndex) => (
                      <div
                        key={copyIndex}
                        data-copia
                        // Sin aire propio: en el empalme dejaría un hueco mayor.
                        className="flex shrink-0 lg:flex-col"
                      >
                        {pieces.map((piece, i) => {
                          const c = categories[piece.category];
                          const highlighted = piece.category === current;
                          return (
                            <Link
                              key={i}
                              href={c.href}
                              tabIndex={-1}
                              draggable={false}
                              className="group block w-32 shrink-0 pr-2.5 sm:w-36 sm:pr-3 lg:w-full lg:pr-0 lg:pb-3"
                            >
                              {piece.photo ? (
                                <span className="relative block aspect-[3/4] overflow-hidden rounded-[18px] bg-surface-sunken">
                                  <Image
                                    src={piece.photo}
                                    alt=""
                                    fill
                                    draggable={false}
                                    // Sin diferir: cualquiera puede ser el
                                    // LCP, y son a lo sumo seis direcciones.
                                    loading="eager"
                                    sizes="(min-width: 1024px) 220px, 144px"
                                    className="pointer-events-none object-cover"
                                  />
                                  {/* Adentro: afuera lo cortaría la columna. */}
                                  <span
                                    className={cn(
                                      // La línea blanca: sobre una foto oscura la tinta no se ve.
                                      "absolute inset-0 rounded-[18px] shadow-[inset_0_0_0_3px_var(--color-ink),inset_0_0_0_5px_rgb(255_255_255/0.9)] transition-opacity duration-500",
                                      highlighted ? "opacity-100" : "opacity-0",
                                    )}
                                  />
                                </span>
                              ) : (
                                <span
                                  className="relative flex aspect-[3/4] flex-col justify-end gap-0.5 rounded-[18px] p-3 text-white transition-colors duration-500 sm:p-4"
                                  style={{
                                    backgroundColor: highlighted
                                      ? "var(--color-ink)"
                                      : VIVID_COLORS[
                                          piece.category % VIVID_COLORS.length
                                        ],
                                  }}
                                >
                                  {/* Que se note que se toca. */}
                                  <span className="absolute top-3 right-3 grid size-8 place-items-center rounded-pill bg-white/20 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 sm:top-4 sm:right-4">
                                    <ArrowUpRight
                                      aria-hidden
                                      className="size-4"
                                    />
                                  </span>
                                  <span className="text-body-sm font-semibold sm:text-body">
                                    {c.name}
                                  </span>
                                  <span className="text-caption">
                                    {productCount(c.quantity)}
                                  </span>
                                </span>
                              )}
                            </Link>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            {rotating ? (
              <button
                type="button"
                onClick={() => setPaused((v) => !v)}
                title={
                  paused ? "Reanudar el movimiento" : "Pausar el movimiento"
                }
                className="absolute right-4 bottom-2 z-30 grid size-11 lg:right-3 lg:bottom-3 place-items-center rounded-pill bg-surface/95 text-ink-secondary shadow-md transition-colors duration-150 hover:text-ink"
              >
                {paused ? (
                  <Play aria-hidden className="size-4" />
                ) : (
                  <Pause aria-hidden className="size-4" />
                )}
                <span className="sr-only">
                  {paused ? "Reanudar el movimiento" : "Pausar el movimiento"}
                </span>
              </button>
            ) : null}
          </div>
        ) : null}

        {chips ? (
          <div className="lg:col-start-1 lg:row-start-3">{chips}</div>
        ) : null}
      </div>
    </section>
  );
}
