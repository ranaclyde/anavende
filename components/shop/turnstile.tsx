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
 * Casi nunca se ve: verifica en segundo plano mientras la persona completa
 * el formulario, y la casilla aparece solo si Cloudflare la pide. El botón
 * no espera a la vista: al enviar, la pantalla pide el token con `token()`,
 * que espera si todavía no llegó.
 *
 * Cada token sirve para un solo pedido: la pantalla llama a `reset()`
 * después de cada envío, haya salido bien o mal.
 */

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

/** Sin verificación, la pantalla no espera ningún token. */
const TURNSTILE_ENABLED = SITE_KEY !== "";

/**
 * Letras, números, `-` y `_`, hasta 32: lo que acepta Cloudflare. GoTrue no
 * la compara: sirve para contar intentos por pantalla, no para frenarlos.
 */
type TurnstileAction = "ingreso" | "alta" | "recuperacion" | "reenvio";

/**
 * El ancho mínimo del widget `flexible`. Con menos lugar (un teléfono de
 * 320 px deja unos 250) se dibuja `compact`, de 150 × 140, y la página no se
 * sale de costado (WCAG 1.4.10).
 */
const FLEXIBLE_MIN_WIDTH = 300;

/**
 * Lo que espera un envío al token antes de rendirse, salvo que la casilla
 * esté a la vista: ahí espera a la persona.
 */
const WAIT_LIMIT_MS = 20_000;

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
      appearance: "always" | "execute" | "interaction-only";
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
      "timeout-callback": () => void;
      "before-interactive-callback": () => void;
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
  /**
   * El token para enviar. Si todavía no llegó, espera, también a que la
   * persona marque la casilla. `null` si la verificación falló: el aviso
   * ya lo dice y no hay que enviar. `undefined` sin Turnstile configurado.
   */
  token(): Promise<string | null | undefined>;
  /** Descarta el token usado y pide uno nuevo. */
  reset(): void;
};

export function Turnstile({
  action,
  noticeId,
  ref,
}: {
  action: TurnstileAction;
  /**
   * Para el `aria-describedby` del botón: vacío casi siempre, y con el
   * motivo si la verificación falló y enviar no hace nada.
   */
  noticeId: string;
  ref?: Ref<TurnstileHandle>;
}) {
  const box = useRef<HTMLDivElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const current = useRef<string | null>(null);
  const waiting = useRef<((token: string | null) => void)[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  // El widget cargó pero no pudo verificar. Cloudflare reintenta solo.
  const [failed, setFailed] = useState(false);
  // Un envío esperó el token más de la cuenta.
  const [slow, setSlow] = useState(false);
  // Si Cloudflare pidió que la persona toque la casilla.
  const [interactive, setInteractive] = useState(false);
  const asking = useRef(false);
  const ask = (value: boolean) => {
    asking.current = value;
    setInteractive(value);
  };

  // Sin casilla ni error no hay nada que ver. Se pliega con `sr-only` y no
  // con `hidden`: el aviso sigue llegando al lector de pantalla, y el widget
  // sigue andando para renovar el token.
  const fold = !interactive && !failed && !loadFailed && !slow;
  const blocked = useRef(false);

  /**
   * Un token sirve para un solo pedido: va al primero que lo espera, o queda
   * guardado. Un fallo, en cambio, les contesta a todos.
   */
  const settle = (token: string | null) => {
    if (token === null) {
      for (const go of waiting.current) go(null);
      waiting.current = [];
      return;
    }
    const go = waiting.current.shift();
    if (go) go(token);
    else current.current = token;
  };

  const onToken = useEffectEvent((token: string | null) => {
    current.current = null;
    if (token === null) return;
    blocked.current = false;
    setFailed(false);
    setSlow(false);
    settle(token);
  });

  const onFailure = useEffectEvent((load: boolean) => {
    current.current = null;
    blocked.current = true;
    if (load) setLoadFailed(true);
    else setFailed(true);
    settle(null);
  });

  useImperativeHandle(ref, () => ({
    token() {
      if (!TURNSTILE_ENABLED) return Promise.resolve(undefined);
      const token = current.current;
      if (token) {
        current.current = null;
        return Promise.resolve(token);
      }
      if (blocked.current) return Promise.resolve(null);
      return new Promise((resolve) => {
        const go = (t: string | null) => {
          clearTimeout(timer);
          resolve(t);
        };
        const timer = setTimeout(() => {
          if (asking.current) return;
          waiting.current = waiting.current.filter((w) => w !== go);
          setSlow(true);
          resolve(null);
        }, WAIT_LIMIT_MS);
        waiting.current.push(go);
      });
    },
    reset() {
      current.current = null;
      ask(false);
      if (widget.current) window.turnstile?.reset(widget.current);
    },
  }));

  useEffect(() => {
    if (!TURNSTILE_ENABLED) return;
    const element = container.current;
    // El ancho se mide en lo que lo contiene: el bloque plegado mide 1 px.
    const parent = box.current?.parentElement;
    if (!element || !parent) return;
    let mounted = true;
    let size: "flexible" | "compact" | null = null;
    const sizeFor = () =>
      parent.clientWidth < FLEXIBLE_MIN_WIDTH ? "compact" : "flexible";

    const render = (turnstile: TurnstileApi) => {
      size = sizeFor();
      widget.current = turnstile.render(element, {
        sitekey: SITE_KEY,
        action,
        language: "es",
        theme: "light",
        size,
        appearance: "interaction-only",
        callback: (token) => onToken(token),
        "expired-callback": () => onToken(null),
        "error-callback": () => onFailure(false),
        "timeout-callback": () => onToken(null),
        "before-interactive-callback": () => ask(true),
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
      onToken(null);
      ask(false);
      render(turnstile);
    });

    loadScript()
      .then((turnstile) => {
        if (!mounted) return;
        render(turnstile);
        resize.observe(parent);
      })
      .catch(() => {
        if (mounted) onFailure(true);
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
    <div
      ref={box}
      // Para los tests: el iframe vive en un shadow DOM cerrado.
      data-turnstile={
        loadFailed || failed || slow
          ? "error"
          : interactive
            ? "casilla"
            : "oculto"
      }
      className={fold ? "sr-only" : "flex flex-col gap-2"}
    >
      <div ref={container} />
      <p id={noticeId} aria-live="polite" className="text-caption text-danger">
        {loadFailed
          ? "No pudimos cargar la verificación. Revisá la conexión, desactivá el bloqueador de anuncios si tenés uno, y recargá la página."
          : failed
            ? "No pudimos comprobar que sos una persona. Lo intentamos de nuevo en unos segundos; si sigue, recargá la página."
            : slow
              ? "La verificación está tardando más de lo normal. Revisá la conexión y probá de nuevo."
              : ""}
      </p>
    </div>
  );
}
