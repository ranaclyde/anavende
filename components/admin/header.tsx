import { ChevronLeft } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

/** Encabezado de una pantalla del panel — DR §6.12. */
export function AdminHeader({
  title,
  subtitle,
  back,
  badges,
  actions,
  portrait,
}: {
  title: React.ReactNode;
  /**
   * Lo que va a la izquierda del título, a la altura de las dos líneas: la
   * cara de un usuario.
   */
  portrait?: React.ReactNode;
  /** La frase bajo el título. Las fichas no la tienen: ahí el título es un dato. */
  subtitle?: React.ReactNode;
  /** A dónde se sale, con el nombre de lo que se abre. */
  back?: { href: string; label: string };
  badges?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4">
      {back ? (
        // `-ml-3`: el relleno del terciario corría el texto del eje del título.
        <Button
          asChild
          variant="tertiary"
          size="sm"
          className="-ml-3 self-start"
        >
          <Link href={back.href}>
            <ChevronLeft aria-hidden />
            {back.label}
          </Link>
        </Button>
      ) : null}

      <div
        className={`flex flex-wrap justify-between gap-3 ${
          subtitle ? "items-start" : "items-center"
        }`}
      >
        {/* Crece y parte su texto en vez de empujar las acciones abajo. */}
        <div className="flex min-w-0 flex-1 basis-80 items-center gap-4">
          {portrait}
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-title text-ink">{title}</h1>
              {badges}
            </div>
            {subtitle ? (
              <p className="text-body-sm text-ink-secondary">{subtitle}</p>
            ) : null}
          </div>
        </div>

        {actions}
      </div>
    </div>
  );
}

/**
 * El fantasma del encabezado, para los `loading.tsx` — DR §8. Vive en este
 * archivo para que el esqueleto y lo real se editen juntos y midan lo mismo.
 */
export function HeaderSkeleton({
  title,
  subtitle,
  back,
  badges = 0,
  actions = [],
  portrait,
}: {
  /** El ancho del título, del largo del de verdad: `w-40`. */
  title: string;
  /** El tamaño del círculo a la izquierda del título, si la ficha lleva cara: `size-16`. */
  portrait?: string;
  /** El ancho de la bajada, o nada si esta pantalla no tiene. */
  subtitle?: string;
  /** El ancho del botón de volver, o nada si la pantalla no vuelve. */
  back?: string;
  badges?: number;
  /** El ancho de cada botón de la derecha. */
  actions?: string[];
}) {
  return (
    <div className="flex flex-col gap-4">
      {/* `h-8` es el alto del botón terciario `sm`. */}
      {back ? (
        <Skeleton className={`h-8 self-start rounded-panel-control ${back}`} />
      ) : null}

      <div
        className={`flex flex-wrap justify-between gap-3 ${
          subtitle ? "items-start" : "items-center"
        }`}
      >
        <div className="flex min-w-0 flex-1 basis-80 items-center gap-4">
          {portrait ? (
            <Skeleton className={`shrink-0 rounded-pill ${portrait}`} />
          ) : null}
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-3">
              {/* `h-7`: el `text-title` real mide 29px, no 24. */}
              <Skeleton className={`h-7 ${title}`} />
              {Array.from({ length: badges }).map((_, i) => (
                <Skeleton key={i} className="h-5 w-20 rounded-pill" />
              ))}
            </div>
            {subtitle ? <Skeleton className={`h-5 ${subtitle}`} /> : null}
          </div>
        </div>

        {actions.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            {actions.map((width, i) => (
              <Skeleton
                key={i}
                className={`h-8 rounded-panel-control ${width}`}
              />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
