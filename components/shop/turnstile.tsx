"use client";

import {
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react";

/**
 * Cloudflare Turnstile (TECHNICAL-SPEC §16). Lo valida GoTrue, no la tienda:
 * el token viaja como `captchaToken`. Sin `NEXT_PUBLIC_TURNSTILE_SITE_KEY` no
 * dibuja nada y la pantalla no espera token.
 *
 * Cada token sirve para un solo pedido: la pantalla llama a `reset()`
 * después de cada envío, haya salido bien o mal.
 */

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

/** Sin verificación, la pantalla no espera ningún token. */
export const TURNSTILE_ENABLED = SITE_KEY !== "";

/**
 * Letras, números, `-` y `_`, hasta 32: lo que acepta Cloudflare. GoTrue no
 * la compara: sirve para contar intentos por pantalla, no para frenarlos.
 */
type TurnstileAction = "ingreso" | "alta" | "recuperacion" | "reenvio";

/**
 * El ancho mínimo del widget `flexible`. Con menos lugar (un teléfono de
 * 320 px deja unos 250) se dibuja `compact`, de 150 × 140, y la página no se
 * sale de costado (WCAG 1.4.10). El mismo corte está en el alto reservado.
 */
const FLEXIBLE_MIN_WIDTH = 300;

const SCRIPT_URL =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type TurnstileApi = {
  render(
    element: HTMLElement,
    options: {
      sitekey: string;
      action: TurnstileAction;
      language: string;
      theme: "light" | "dark" | "auto";
      size: "normal" | "flexible" | "compact";
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
    },
  ): string;
  reset(id: string): void;
  remove(id: string): void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loading: Promise<TurnstileApi> | null = null;

function loadScript(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);

  loading ??= new Promise((ready, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () =>
      window.turnstile
        ? ready(window.turnstile)
        : reject(new Error("Turnstile no quedó disponible"));
    script.onerror = () => {
      // Si no, un fallo de red dejaría la promesa rechazada para siempre.
      loading = null;
      reject(new Error("No se pudo cargar Turnstile"));
    };
    document.head.appendChild(script);
  });

  return loading;
}

export type TurnstileHandle = {
  /** Descarta el token usado y pide uno nuevo. */
  reset(): void;
};

export function Turnstile({
  action,
  onToken,
  noticeId,
  ref,
}: {
  action: TurnstileAction;
  /** El token listo, o `null` cuando vence, falla o se reinicia. */
  onToken: (token: string | null) => void;
  /** Para el `aria-describedby` del botón, que espera al token. */
  noticeId: string;
  ref?: Ref<TurnstileHandle>;
}) {
  const container = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const [ready, setReady] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  const emitToken = useEffectEvent((token: string | null) => {
    setReady(token !== null);
    onToken(token);
  });

  useImperativeHandle(ref, () => ({
    reset() {
      setReady(false);
      onToken(null);
      if (widget.current) window.turnstile?.reset(widget.current);
    },
  }));

  useEffect(() => {
    if (!TURNSTILE_ENABLED) return;
    const element = container.current;
    if (!element) return;
    let mounted = true;
    let size: "flexible" | "compact" | null = null;
    const sizeFor = () =>
      element.clientWidth < FLEXIBLE_MIN_WIDTH ? "compact" : "flexible";

    const render = (turnstile: TurnstileApi) => {
      size = sizeFor();
      widget.current = turnstile.render(element, {
        sitekey: SITE_KEY,
        action,
        language: "es",
        theme: "light",
        size,
        callback: (token) => emitToken(token),
        "expired-callback": () => emitToken(null),
        "error-callback": () => emitToken(null),
      });
    };

    // Con zoom o al achicar la ventana, el ancho puede cruzar el corte con
    // la página abierta: se vuelve a dibujar del tamaño que entra, y el
    // token anterior se descarta.
    const resize = new ResizeObserver(() => {
      const turnstile = window.turnstile;
      if (!turnstile || !widget.current || sizeFor() === size) return;
      turnstile.remove(widget.current);
      widget.current = null;
      emitToken(null);
      render(turnstile);
    });

    loadScript()
      .then((turnstile) => {
        if (!mounted) return;
        render(turnstile);
        resize.observe(element);
      })
      .catch(() => {
        if (mounted) setLoadFailed(true);
      });

    return () => {
      mounted = false;
      resize.disconnect();
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
    // `action` no cambia en la vida de una pantalla.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!TURNSTILE_ENABLED) return null;

  return (
    <div className="@container flex flex-col gap-2">
      {/* Alto reservado: si no, el formulario salta al aparecer el widget. */}
      <div
        ref={container}
        className="min-h-[140px] @min-[300px]:min-h-[65px]"
      />
      <p
        id={noticeId}
        aria-live="polite"
        className={
          loadFailed
            ? "text-caption text-danger"
            : "text-caption text-ink-secondary"
        }
      >
        {loadFailed
          ? "No pudimos cargar la verificación. Revisá la conexión, desactivá el bloqueador de anuncios si tenés uno, y recargá la página."
          : ready
            ? ""
            : "Esperá un segundo: estamos comprobando que sos una persona."}
      </p>
    </div>
  );
}
