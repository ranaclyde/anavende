import Link from "next/link";

import { cn } from "@/lib/utils";

type AdminTab = {
  href: string;
  label: string;
  isActive: boolean;
  /** Cuántos hay de esto. Solo el segmentado lo dibuja. */
  count?: number;
  /** Desde la computadora ancha no se dibuja: lo que abre ya está a la vista. */
  hiddenFromXl?: boolean;
};

/**
 * Las solapas del panel — DR §6.9. Segmentado cuando cambia qué se ve del
 * mismo listado (con número); subrayado cuando cambia la pantalla (sin
 * número). Son enlaces: cada solapa tiene su dirección.
 */
export function AdminTabs({
  label,
  variant,
  tabs,
  countLabel,
}: {
  /** El `aria-label` del `<nav>`: qué elige esta tira. */
  label: string;
  variant: "segmentado" | "subrayado";
  tabs: readonly AdminTab[];
  /**
   * Cómo se lee el número en voz alta: «3 órdenes». El número suelto se
   * esconde de los lectores.
   */
  countLabel?: (n: number) => string;
}) {
  const segmented = variant === "segmentado";

  return (
    // En el teléfono, una sola tira que se desliza.
    <nav
      aria-label={label}
      // `relative`: los conteos `sr-only` se ubican acá y no en la página,
      // que si no se ensancha con ellos.
      className="relative max-w-full max-md:overflow-x-auto"
    >
      <ul
        className={cn(
          "flex flex-wrap gap-1 max-md:flex-nowrap",
          segmented
            ? "inline-flex rounded-panel-control bg-surface-sunken p-1"
            : "border-b border-border",
        )}
      >
        {tabs.map((tab) => (
          <li
            key={tab.href}
            className={cn("shrink-0", tab.hiddenFromXl && "xl:hidden")}
          >
            <Link
              href={tab.href}
              aria-current={tab.isActive ? "page" : undefined}
              className={cn(
                "flex items-center gap-1.5 px-3",
                "text-body-sm transition-colors duration-150",
                segmented
                  ? cn(
                      // 44px abajo de `md`: es un enlace que se toca.
                      "h-8 max-md:h-11 rounded-panel-control",
                      tab.isActive
                        ? "bg-surface font-medium text-ink shadow-sm"
                        : "text-ink-secondary hover:text-ink",
                    )
                  : cn(
                      "-mb-px h-10 max-md:h-11 rounded-t-panel-control border-b-2",
                      tab.isActive
                        ? "border-brand font-medium text-brand"
                        : "border-transparent text-ink-secondary hover:text-ink",
                    ),
              )}
            >
              {tab.label}
              {segmented && tab.count !== undefined ? (
                <>
                  <span
                    aria-hidden
                    // El conteo pesa igual en la activa: un gris más claro no llega a AA.
                    className="text-caption tabular-nums text-ink-secondary"
                  >
                    {tab.count}
                  </span>
                  <span className="sr-only">
                    ({countLabel?.(tab.count) ?? tab.count})
                  </span>
                </>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
