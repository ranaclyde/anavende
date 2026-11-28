"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Unos ocho renglones de `text-body-sm`. */
const COLLAPSED_HEIGHT = 160;

/** Lo que tiene que sobrar para que valga plegar: unos cuatro renglones. */
const MIN_HIDDEN = 80;

type CollapseState = "midiendo" | "corta" | "plegada" | "abierta";

/**
 * El contenido llega pintado desde el servidor: el Markdown es `server-only`.
 * Antes de medir ya se corta, para que una larga no salte al plegarse. El
 * texto escondido queda recortado, no se saca: el lector de pantalla lo lee.
 */
export function CollapsibleDescription({ children }: { children: ReactNode }) {
  const id = useId();
  const contentRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<CollapseState>("midiendo");
  const [height, setHeight] = useState(0);

  // Se vuelve a medir al cambiar el ancho o cargar la fuente.
  useEffect(() => {
    const node = contentRef.current;
    if (!node) return;
    const measure = () => {
      const total = node.scrollHeight;
      setHeight(total);
      setStatus((previous) => {
        if (total <= COLLAPSED_HEIGHT + MIN_HIDDEN) return "corta";
        return previous === "abierta" ? "abierta" : "plegada";
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    // El hijo y no la caja: la caja tiene el alto recortado y no cambia.
    if (node.firstElementChild) observer.observe(node.firstElementChild);
    return () => observer.disconnect();
  }, []);

  const collapsible = status === "plegada" || status === "abierta";

  function toggle() {
    if (status === "abierta") {
      // Al plegar, si el comienzo ya salió de la pantalla, se vuelve a él.
      const sectionEl = contentRef.current?.closest("section");
      if (sectionEl && sectionEl.getBoundingClientRect().top < 0) {
        const reducedMotion = matchMedia(
          "(prefers-reduced-motion: reduce)",
        ).matches;
        sectionEl.scrollIntoView({
          block: "start",
          behavior: reducedMotion ? "auto" : "smooth",
        });
      }
      setStatus("plegada");
    } else {
      setStatus("abierta");
    }
  }

  return (
    <>
      <div
        ref={contentRef}
        id={id}
        style={{
          maxHeight:
            status === "corta"
              ? undefined
              : status === "abierta"
                ? height
                : COLLAPSED_HEIGHT,
        }}
        className={cn(
          "overflow-hidden motion-safe:transition-[max-height] motion-safe:duration-300 motion-safe:ease-out",
          // Máscara y no degradado: no depende del color del fondo.
          status === "plegada" &&
            "[mask-image:linear-gradient(to_bottom,black_55%,transparent)]",
        )}
      >
        {children}
      </div>

      {collapsible ? (
        <Button
          type="button"
          variant="tertiary"
          // `-ml-4`: alinea el texto del botón con el de la descripción.
          className="-ml-4 mt-1 self-start"
          aria-expanded={status === "abierta"}
          aria-controls={id}
          onClick={toggle}
        >
          {status === "abierta" ? "Mostrar menos" : "Mostrar más"}
          <ChevronDown
            aria-hidden
            className={cn(
              "motion-safe:transition-transform motion-safe:duration-200",
              status === "abierta" && "rotate-180",
            )}
          />
        </Button>
      ) : null}
    </>
  );
}
