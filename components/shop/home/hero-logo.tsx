"use client";

import { useEffect, type CSSProperties } from "react";

import {
  LOGO_SEEN_KEY,
  MARK_SIZE,
  LETTERS_IN_MARK,
  WORDMARK,
  PIECES,
} from "@/lib/logo";

/**
 * La animación es CSS (`marca-del-hero` en `globals.css`), para que arranque
 * antes de hidratar; en reposo se ve el estado final. Una vez por visita
 * (docs/MARCA.md): `data-marca-vista` en `<html>` sobrevive a la navegación, y
 * para la recarga el script de `app/layout.tsx` lo repone desde `sessionStorage`.
 */

function markLogoSeen() {
  document.documentElement.setAttribute("data-marca-vista", "");
}

// En las unidades de la palabra (mayúscula de 1000).
const [x, y, , height] = WORDMARK.box;

/** Un 25 % más alta que la palabra, centrada en alto y apoyada a la izquierda. */
const GRID_SIDE = height * 1.25;
const GRID_SCALE = GRID_SIDE / MARK_SIZE;
const GRID_ORIGIN = [x, y + height / 2 - GRID_SIDE / 2];

/** El `transform` que lleva una letra de la palabra a su celda de la grilla. */
function fromGrid(
  box: readonly [number, number, number, number],
  [cx, cy]: readonly [number, number],
) {
  const scale = (LETTERS_IN_MARK.capHeight * GRID_SCALE) / (box[3] - box[1]);
  const targetX = GRID_ORIGIN[0] + cx * GRID_SCALE;
  const targetY = GRID_ORIGIN[1] + cy * GRID_SCALE;
  const centerX = (box[0] + box[2]) / 2;
  const centerY = (box[1] + box[3]) / 2;
  const tx = targetX - centerX * scale;
  const ty = targetY - centerY * scale;
  return {
    "--desde": `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${scale.toFixed(4)})`,
  } as CSSProperties;
}

const FROM_A = fromGrid(WORDMARK.boxOfA, LETTERS_IN_MARK.a);
const FROM_V = fromGrid(WORDMARK.boxOfV, LETTERS_IN_MARK.v);
const VIEW_BOX = WORDMARK.box.join(" ");
const GRID_TRANSFORM = `translate(${GRID_ORIGIN.join(" ")}) scale(${GRID_SCALE})`;

export function HeroLogo() {
  useEffect(() => {
    try {
      sessionStorage.setItem(LOGO_SEEN_KEY, "1");
    } catch {
      // Sin almacenamiento, la animación se repite al recargar: nada más.
    }
  }, []);

  return (
    // La caja mide lo que la palabra en texto, para que lo de abajo no se mueva.
    <span className="flex h-(--text-display) items-center sm:h-(--text-marca)">
      <svg
        aria-hidden
        focusable="false"
        viewBox={VIEW_BOX}
        // 0,74 = alto de mayúscula de Inter (0,727) por la caja de la
        // palabra (1,018): la misma mayúscula que tenía el texto.
        className="marca-del-hero h-[calc(var(--text-display)*0.74)] w-auto overflow-visible text-logo sm:h-[calc(var(--text-marca)*0.74)]"
        onAnimationEnd={(event) => {
          if (event.animationName === "marca-del-hero-resto") markLogoSeen();
        }}
      >
        <g fill="currentColor" fillRule="evenodd">
          <g transform={GRID_TRANSFORM}>
            <path className="marca-del-hero-grilla" d={PIECES.frame} />
            <path className="marca-del-hero-grilla" d={PIECES.joystick} />
            <path className="marca-del-hero-grilla" d={PIECES.headphones} />
          </g>
          <path className="marca-del-hero-resto" d={WORDMARK.parts.na} />
          <path
            className="marca-del-hero-resto marca-del-hero-ende"
            d={WORDMARK.parts.ende}
          />
          <path
            className="marca-del-hero-letra"
            style={FROM_A}
            d={WORDMARK.parts.a}
          />
          <path
            className="marca-del-hero-letra marca-del-hero-v"
            style={FROM_V}
            d={WORDMARK.parts.v}
          />
        </g>
      </svg>
    </span>
  );
}
