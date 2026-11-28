import Link from "next/link";

import { SeasonalOrnament } from "@/components/shop/seasonal-ornament";
import type { Scene } from "@/lib/scenes";
import { MARK_SIZE, WORDMARK, PIECES } from "@/lib/logo";
import { SQUARE_TOUCH_AREA, cn } from "@/lib/utils";

/**
 * Isotipo, palabra y logo (DESIGN-REFERENCE §2.3), en línea desde
 * `lib/logo.ts` y con el color del texto.
 */

const MARK_VIEW_BOX = `0 0 ${MARK_SIZE} ${MARK_SIZE}`;
const WORDMARK_VIEW_BOX = WORDMARK.box.join(" ");
const MARK_PATHS = Object.values(PIECES);

/** El isotipo solo, sin enlace. */
export function LogoMark({
  light = false,
  className,
}: {
  light?: boolean;
  className?: string;
}) {
  return (
    <svg
      aria-hidden
      focusable="false"
      viewBox={MARK_VIEW_BOX}
      className={cn(
        "size-8 shrink-0",
        light ? "text-ink-inverse" : "text-logo",
        className,
      )}
    >
      <g fill="currentColor" fillRule="evenodd">
        {MARK_PATHS.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </g>
    </svg>
  );
}

/** «AnaVende» en trazo, medida contra `--isotipo` (`HORIZONTAL` en `lib/logo.ts`). */
function Wordmark({ light = false }: { light?: boolean }) {
  return (
    <svg
      aria-hidden
      focusable="false"
      viewBox={WORDMARK_VIEW_BOX}
      // 0,45 de mayúscula por 1,018: la caja incluye lo que la «e» y la «d»
      // bajan de la línea de base.
      className={cn(
        "h-[calc(var(--isotipo)*0.458)] w-auto shrink-0",
        light ? "text-ink-inverse" : "text-logo",
      )}
    >
      <path fill="currentColor" d={WORDMARK.d} />
    </svg>
  );
}

/** Isotipo y palabra, sin enlace. */
export function HorizontalLogo({
  light = false,
  className,
}: {
  light?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-[calc(var(--isotipo)*0.3)] [--isotipo:2rem]",
        className,
      )}
    >
      <LogoMark light={light} className="size-(--isotipo)" />
      <Wordmark light={light} />
    </span>
  );
}

/** El logo del encabezado, con su enlace al inicio: solo el isotipo. */
export function Logo({
  href = "/",
  scene = null,
  className,
}: {
  href?: string;
  scene?: Scene | null;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "relative inline-flex shrink-0 items-center rounded-pill",
        SQUARE_TOUCH_AREA,
        className,
      )}
      aria-label="AnaVende, ir al inicio"
    >
      <span className="relative grid shrink-0">
        <LogoMark />
        {scene ? <SeasonalOrnament scene={scene} /> : null}
      </span>
    </Link>
  );
}
