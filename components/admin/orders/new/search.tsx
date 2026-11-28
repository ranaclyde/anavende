"use client";

import { Search } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { Input } from "@/components/ui/input";

/** Menos que esto no busca: con una letra coincide medio catálogo. */
const MINIMUM = 2;

/**
 * Una petición por pausa al escribir. El contador descarta las respuestas
 * tardías: si no, «tec» puede pisar a «teclado».
 *
 * `buscar` tiene que ser estable (una acción importada): es dependencia del
 * efecto.
 */
export function useSearch<T>(
  term: string,
  search: (q: string) => Promise<T[]>,
) {
  const q = term.trim();
  const short = q.length < MINIMUM;

  // «Buscando» se deduce de que el término de la respuesta no sea el de ahora.
  const [response, setResponse] = useState<{ q: string; results: T[] }>({
    q: "",
    results: [],
  });
  const last = useRef(0);

  // En el render y no en el efecto, que pintaría primero la lista vieja.
  if (short && (response.q !== "" || response.results.length > 0)) {
    setResponse({ q: "", results: [] });
  }

  useEffect(() => {
    // Lo que estuviera en vuelo ya no corresponde a lo que dice el campo.
    const requestId = ++last.current;
    if (short) return;

    const timer = setTimeout(async () => {
      const r = await search(q);
      if (requestId !== last.current) return;
      setResponse({ q, results: r });
    }, 300);

    return () => clearTimeout(timer);
  }, [q, short, search]);

  return {
    results: response.results,
    searching: !short && response.q !== q,
  };
}

/**
 * El diálogo que lo contiene tiene que tener alto fijo (`ALTO_DEL_DIALOGO`):
 * si no, la zona de resultados crece y se achica con cada tecla.
 */
export function SearchBody({
  field,
  label,
  placeholder,
  term,
  onChange,
  searching,
  quantity,
  initial,
  empty,
  children,
}: {
  field: string;
  label: string;
  placeholder: string;
  term: string;
  onChange: (term: string) => void;
  searching: boolean;
  quantity: number;
  /** Lo que se dice antes de escribir. */
  initial: ReactNode;
  empty: ReactNode;
  children: ReactNode;
}) {
  const q = term.trim();

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-col gap-2">
        <label htmlFor={field} className="sr-only">
          {label}
        </label>
        <div className="relative">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-tertiary"
          />
          <Input
            id={field}
            value={term}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            // Enter no envía el formulario: se está esperando la lista.
            onKeyDown={(ev) => {
              if (ev.key === "Enter") ev.preventDefault();
            }}
            // `admin:pl-9`: si no, el `admin:px-3` del panel le gana y la lupa
            // queda encima del texto.
            className="pl-9 admin:pl-9"
            autoComplete="off"
          />
        </div>
      </div>

      {/* Se anuncia a lectores de pantalla (§9). */}
      <div aria-live="polite" className="sr-only">
        {searching
          ? "Buscando"
          : quantity === 0
            ? ""
            : `${quantity} resultados`}
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-panel-card border border-border">
        {quantity > 0 ? (
          <ul className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            {children}
          </ul>
        ) : (
          <p className="m-auto max-w-xs px-4 text-center text-body-sm text-ink-secondary">
            {q.length < MINIMUM ? initial : searching ? "Buscando…" : empty}
          </p>
        )}
      </div>
    </div>
  );
}

/** Fijo, y nunca más que el tope de DR §6.14. */
export const DIALOG_HEIGHT = "h-[min(40rem,85svh)] sm:max-w-xl";

export const RESULT_ROW =
  "flex w-full items-center gap-3 px-3 py-2 text-left transition-colors duration-150 hover:bg-surface-sunken focus-visible:bg-surface-sunken";
