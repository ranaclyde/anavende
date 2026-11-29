"use client";

import { Heart } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";

import { pauseProps, usePausedAccount } from "@/components/shop/paused-account";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import {
  toggleFavorite,
  rememberPendingFavorite,
  resumePendingFavorite,
} from "@/modules/users/favorites/actions";

/**
 * Guardar en favoritos (RF-10): corazón solo en la tarjeta, botón «Guardar»
 * en la ficha. Sin sesión es un enlace a ingresar que anota qué se quería
 * guardar y lo guarda al volver (RF-05).
 */

type FavoriteShape = "corazon" | "guardar";

type Props = {
  productId: string;
  name: string;
  marked: boolean;
  signedIn: boolean;
  /** A dónde volver después de ingresar, relativa. */
  returnTo: string;
  shape: FavoriteShape;
};

export function FavoriteButton({ signedIn, ...props }: Props) {
  return signedIn ? <FavoriteToggle {...props} /> : <SignInToSave {...props} />;
}

/**
 * Cada latido cambia la `key` y reinicia el pulso; en cero no late, así no se
 * mueve al cargar. Late el envoltorio: un `transform` sobre el `<svg>` no
 * siempre se acelera por hardware.
 */
function AnimatedHeart({
  marked,
  beats = 0,
  className,
}: {
  marked: boolean;
  beats?: number;
  className?: string;
}) {
  return (
    <span
      key={beats}
      aria-hidden
      className={cn("inline-flex", beats > 0 && "motion-safe:animate-latido")}
    >
      <Heart
        className={cn(
          "transition-colors duration-150",
          marked ? "fill-brand text-brand" : "",
          className,
        )}
      />
    </span>
  );
}

/** 36px a la vista y 44 de área táctil (`HIT_AREA`). */
const CIRCLE =
  "grid size-9 place-items-center rounded-full bg-surface/92 text-ink shadow-sm group-focus-visible/favorito:shadow-focus motion-safe:transition-transform motion-safe:group-active/favorito:scale-90";

const HIT_AREA =
  "group/favorito grid size-11 place-items-center rounded-full outline-none disabled:cursor-not-allowed disabled:opacity-50";

function FavoriteToggle({
  productId,
  name,
  marked,
  shape,
}: Omit<Props, "signedIn">) {
  const [, startTransition] = useTransition();
  // Con la baja pedida se ve el estado, pero no se cambia.
  const pause = pauseProps(usePausedAccount());

  // El estado propio manda y sigue al del servidor solo cuando ése cambia:
  // guardar no refresca, pero retomar un pendiente sí. Al pintar y no con un
  // efecto, que dibujaría un cuadro con el valor viejo.
  const [fromServer, setFromServer] = useState(marked);
  const [current, setCurrent] = useState(marked);
  if (marked !== fromServer) {
    setFromServer(marked);
    setCurrent(marked);
  }

  const [announcement, setAnnouncement] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [beats, setBeats] = useState(0);

  // Optimista: si el servidor lo rechaza, vuelve y el motivo queda escrito.
  // Late solo al marcar, para que el movimiento diga cuál de las dos pasó.
  function toggle() {
    const next = !current;
    setCurrent(next);
    if (next) setBeats((n) => n + 1);
    setError(null);
    setAnnouncement("");

    startTransition(async () => {
      const r = await toggleFavorite({ productId, marked: next });
      if (r.ok) {
        setAnnouncement(
          next ? "Guardado en favoritos" : "Quitado de favoritos",
        );
      } else {
        setCurrent(!next);
        setError(r.message);
      }
    });
  }

  return (
    <div className={cn("relative", shape === "guardar" && "flex flex-1")}>
      {shape === "corazon" ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={toggle}
              className={HIT_AREA}
              {...pause}
            >
              <span className={CIRCLE}>
                <AnimatedHeart
                  marked={current}
                  beats={beats}
                  className="size-5"
                />
              </span>
              <span className="sr-only">
                {current
                  ? `Quitar ${name} de favoritos`
                  : `Guardar ${name} en favoritos`}
              </span>
            </button>
          </TooltipTrigger>
          <TooltipContent>
            {current ? "Quitar de favoritos" : "Guardar en favoritos"}
          </TooltipContent>
        </Tooltip>
      ) : (
        <Button
          variant="secondary"
          size="md"
          onClick={toggle}
          className="flex-1"
          {...pause}
        >
          <AnimatedHeart marked={current} beats={beats} />
          {/*
            El nombre accesible empieza por el texto a la vista, para quien
            maneja con la voz.
          */}
          {current ? (
            <>
              Guardado
              <span className="sr-only">: tocá para quitarlo de favoritos</span>
            </>
          ) : (
            <>
              Guardar<span className="sr-only"> en favoritos</span>
            </>
          )}
        </Button>
      )}

      {/* Siempre montada: el lector solo anuncia cambios de una región que ya estaba. */}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
      {error === null ? null : (
        <p
          role="alert"
          className="absolute top-full right-0 z-20 mt-1 w-max max-w-48 rounded-card bg-surface px-3 py-1.5 text-caption text-danger shadow-md"
        >
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * La anotación no se espera: la navegación es blanda y la cookie llega antes
 * de que alguien termine de escribir la contraseña.
 */
function SignInToSave({
  productId,
  name,
  returnTo,
  shape,
}: Omit<Props, "signedIn" | "marked">) {
  const href = `/ingresar?volver=${encodeURIComponent(returnTo)}`;
  const rememberPending = () => {
    void rememberPendingFavorite({ productId });
  };

  if (shape === "corazon") {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Link href={href} onClick={rememberPending} className={HIT_AREA}>
            <span className={CIRCLE}>
              <AnimatedHeart marked={false} className="size-5" />
            </span>
            <span className="sr-only">
              Iniciá sesión para guardar {name} en favoritos
            </span>
          </Link>
        </TooltipTrigger>
        <TooltipContent>Guardar en favoritos</TooltipContent>
      </Tooltip>
    );
  }

  return (
    <Button asChild variant="secondary" size="md" className="flex-1">
      <Link href={href} onClick={rememberPending}>
        <AnimatedHeart marked={false} />
        Guardar
        <span className="sr-only">
          : iniciá sesión para guardarlo en favoritos
        </span>
      </Link>
    </Button>
  );
}

/**
 * Retoma el favorito anotado antes de ingresar (RF-05); lo monta el layout
 * solo cuando hay uno. Si falla no dice nada: el corazón vacío ya es la verdad.
 */
export function ResumeFavorite() {
  const requested = useRef(false);

  useEffect(() => {
    // En desarrollo React monta dos veces, y dos llamadas leerían la misma cookie.
    if (requested.current) return;
    requested.current = true;
    void resumePendingFavorite({});
  }, []);

  return null;
}
