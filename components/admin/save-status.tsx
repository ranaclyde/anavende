import { CircleCheck, CircleDot } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Lo que la barra de guardado dice de la pantalla (DESIGN.md, «Guardar»).
 *
 * El `<p>` está siempre, aunque no diga nada: una región `aria-live` que
 * aparece junto con su texto no se anuncia.
 */
export type SaveStatus = "guardado" | "sin-guardar" | "actualizado";

const LEGEND = {
  guardado: {
    texto: "Guardado",
    Icono: CircleCheck,
    tono: "text-ink-secondary",
  },
  "sin-guardar": {
    texto: "Cambios sin guardar",
    Icono: CircleDot,
    tono: "text-warning",
  },
  actualizado: {
    texto: "Actualizado",
    Icono: CircleCheck,
    tono: "text-success",
  },
} as const;

export function SaveStatus({
  status,
  className,
}: {
  status: SaveStatus | null;
  className?: string;
}) {
  const legend = status ? LEGEND[status] : null;

  return (
    <p
      aria-live="polite"
      className={cn(
        "mr-auto flex items-center gap-1.5 text-body-sm",
        legend?.tono,
        className,
      )}
    >
      {legend ? (
        <>
          <legend.Icono aria-hidden className="size-4 shrink-0" />
          {legend.texto}
        </>
      ) : null}
    </p>
  );
}
