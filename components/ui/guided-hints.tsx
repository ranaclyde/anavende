"use client";

import type { Config, Driver, DriveStep, PopoverDOM } from "driver.js";
import { CircleHelp } from "lucide-react";
import { useEffect, useRef } from "react";

import { buttonVariants } from "@/components/ui/button";
import { useFrameAttributes } from "@/components/ui/scale";
import { cn } from "@/lib/utils";

/**
 * Ayuda guiada con Driver.js (RF-36, RF-37): se abre sola la primera vez y
 * después con este botón. Lo visto se anota en `localStorage`; si no anda, no
 * se abre sola, o aparecería en cada visita.
 *
 * Si falta un paso obligatorio, el recorrido espera a otra visita. Cada paso
 * señala el primer `data-ayuda` visible: una pieza puede estar dos veces, una
 * por ancho, y la oculta viene primero.
 *
 * Su CSS no se importa: sin capa les ganaría a las utilidades de Tailwind; el
 * globo se dibuja en `globals.css`.
 */

export type HintStep = {
  /** Valor del `data-ayuda` del elemento que se resalta. */
  element: string;
  title: string;
  text: string;
  /** Si falta en pantalla, se saltea en vez de frenar el recorrido. */
  optional?: boolean;
};

const SEEN_HINTS_KEY = "anavende:ayudas:v1";

function readSeen(): string[] | null {
  try {
    const raw = window.localStorage.getItem(SEEN_HINTS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === "string")
      : [];
  } catch {
    return null;
  }
}

function markSeen(id: string): void {
  const seen = readSeen();
  if (seen === null || seen.includes(id)) return;
  try {
    window.localStorage.setItem(SEEN_HINTS_KEY, JSON.stringify([...seen, id]));
  } catch {
    // Sin almacenamiento no hay dónde anotarla, y no se abre sola (arriba).
  }
}

function findElement(step: HintStep): Element | null {
  const elements = document.querySelectorAll(`[data-ayuda="${step.element}"]`);
  // Un elemento oculto —`display: none`, el del otro ancho— no tiene cajas.
  for (const element of elements) {
    if (element.getClientRects().length > 0) return element;
  }
  return null;
}

/** Los pasos que se pueden mostrar hoy, o `null` si falta uno obligatorio. */
function buildSteps(hintSteps: HintStep[]): DriveStep[] | null {
  const built: DriveStep[] = [];
  for (const step of hintSteps) {
    const element = findElement(step);
    if (!element) {
      if (step.optional) continue;
      return null;
    }
    built.push({
      element,
      popover: { title: step.title, description: step.text },
    });
  }
  return built.length > 0 ? built : null;
}

const CLOSE_ICON =
  '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

/**
 * Driver.js recrea el globo en cada paso. El foco va a «Siguiente» y no a la
 * cruz, diferido porque la librería enfoca después de este gancho.
 */
function stylePopover(
  popover: PopoverDOM,
  frame: ReturnType<typeof useFrameAttributes>,
): void {
  popover.wrapper.setAttribute("aria-modal", "true");
  for (const [name, value] of Object.entries(frame)) {
    if (value) popover.wrapper.setAttribute(name, value);
  }
  // `<header>` y `<footer>` sueltos son las regiones «banner» y «contentinfo»
  // de la página para un lector de pantalla.
  popover.title.setAttribute("role", "heading");
  popover.title.setAttribute("aria-level", "2");
  popover.footer.setAttribute("role", "none");
  popover.nextButton.className = cn(
    popover.nextButton.className,
    buttonVariants({ variant: "brand", size: "md" }),
  );
  popover.previousButton.className = cn(
    popover.previousButton.className,
    buttonVariants({ variant: "tertiary", size: "md" }),
  );
  // `absolute` acá y no en `globals.css`: el `relative` de la variante es
  // una utilidad y le ganaría a la capa de componentes.
  popover.closeButton.className = cn(
    popover.closeButton.className,
    buttonVariants({ variant: "tertiary", size: "icon" }),
    "absolute top-2 right-2",
  );
  popover.closeButton.innerHTML = CLOSE_ICON;
  // Driver.js les pone `display: block` en línea, que le gana a `inline-flex`.
  // Solo se borra el `block`; el `none` de un botón que no va se respeta.
  for (const button of [
    popover.closeButton,
    popover.nextButton,
    popover.previousButton,
  ]) {
    if (button.style.display === "block")
      button.style.removeProperty("display");
  }
  setTimeout(() => popover.nextButton.focus());
}

export function GuidedHints({
  id,
  hintSteps,
  size = "md",
  className,
}: {
  /** Una por pantalla: es lo que se anota como vista. */
  id: string;
  hintSteps: HintStep[];
  /** `sm` en el encabezado del panel, al lado de sus otras acciones. */
  size?: "sm" | "md";
  className?: string;
}) {
  const frame = useFrameAttributes();
  const button = useRef<HTMLButtonElement>(null);
  const driverRef = useRef<Driver | null>(null);
  // El `import()` tarda: sin esto, un doble toque abriría dos recorridos.
  const opening = useRef(false);
  // Y si se fue de la pantalla mientras llegaba, no se abre en la siguiente.
  const mounted = useRef(false);

  async function openTour() {
    if (opening.current || driverRef.current?.isActive()) return;
    const steps = buildSteps(hintSteps);
    if (!steps) return;

    opening.current = true;
    const { driver } = await import("driver.js").finally(() => {
      opening.current = false;
    });
    if (!mounted.current) return;
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    const config: Config = {
      steps,
      animate: !reducedMotion,
      // Driver.js ubica el globo antes de que termine el desplazamiento suave,
      // y queda lejos de lo que señala.
      smoothScroll: false,
      overlayColor: "rgb(17 16 16)",
      overlayOpacity: 0.55,
      stagePadding: 8,
      stageRadius: frame["data-scale"] ? 12 : 20,
      popoverClass: "ayuda-guiada",
      // Que un toque en lo resaltado no navegue a mitad del recorrido.
      disableActiveInteraction: true,
      showProgress: steps.length > 1,
      progressText: "{{current}} de {{total}}",
      nextBtnText: "Siguiente",
      prevBtnText: "Anterior",
      doneBtnText: "Listo",
      closeBtnLabel: "Cerrar la guía",
      onPopoverRender: (popover) => stylePopover(popover, frame),
      // El foco vuelve al botón; diferido, como en `stylePopover`.
      onDestroyed: () => {
        driverRef.current = null;
        setTimeout(() => button.current?.focus());
      },
    };

    driverRef.current = driver(config);
    driverRef.current.drive();
    // Mostrada es vista, y no al cerrarla: Driver.js no llama a `onDestroyed`
    // si se cierra durante el fundido de entrada.
    markSeen(id);
  }

  useEffect(() => {
    mounted.current = true;
    const seen = readSeen();
    if (seen !== null && !seen.includes(id)) void openTour();
    return () => {
      mounted.current = false;
      driverRef.current?.destroy();
    };
    // `hintSteps` cambia de identidad en cada render del padre y volvería a abrirla.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  return (
    <button
      ref={button}
      type="button"
      onClick={() => void openTour()}
      className={cn(buttonVariants({ variant: "tertiary", size }), className)}
    >
      <CircleHelp aria-hidden />
      Ayuda
    </button>
  );
}
