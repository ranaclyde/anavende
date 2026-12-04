"use client";

import { useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

import { Button } from "@/components/ui/button";
import { SQUARE_TOUCH_AREA, cn } from "@/lib/utils";

/**
 * «Copiado» dura el doble que en «Compartir»: el código se mira antes de
 * pegarlo. Sin contexto seguro (IP de la LAN) no hay portapapeles, y se dice.
 */
export function Sku({ sku }: { sku: string }) {
  const [status, setStatus] = useState<"listo" | "copiado" | "sin-copiar">(
    "listo",
  );
  // Sin esto, el temporizador del primer toque corta el «Copiado» del segundo.
  const timer = useRef<number | undefined>(undefined);
  // La `key` del tilde, para que se dibuje de nuevo en cada toque.
  const [copyCount, setCopyCount] = useState(0);

  function show(next: "copiado" | "sin-copiar", ms: number) {
    window.clearTimeout(timer.current);
    setStatus(next);
    timer.current = window.setTimeout(() => setStatus("listo"), ms);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(sku);
      setCopyCount((n) => n + 1);
      show("copiado", 4000);
    } catch {
      show("sin-copiar", 6000);
    }
  }

  const copied = status === "copiado";

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1 text-body-sm text-ink-secondary">
        <p>
          SKU: <span className="font-medium text-ink tabular-nums">{sku}</span>
        </p>
        <Button
          variant="tertiary"
          size="sm"
          onClick={copy}
          // Fijo: lo anuncia la región viva.
          aria-label="Copiar SKU"
          className={cn(
            "relative px-2",
            SQUARE_TOUCH_AREA,
            copied && "text-success hover:text-success",
          )}
        >
          {copied ? (
            <Check
              key={copyCount}
              aria-hidden
              className="[&_path]:animate-tilde-copiado [&_path]:[stroke-dasharray:24]"
            />
          ) : (
            <Copy aria-hidden />
          )}
        </Button>
        {copied ? (
          <span aria-hidden className="font-medium text-success">
            Copiado
          </span>
        ) : null}
      </div>

      {status === "sin-copiar" ? (
        <p className="text-caption text-ink-secondary">
          No pudimos copiarlo. Seleccioná el código y copialo a mano.
        </p>
      ) : null}

      <p aria-live="polite" className="sr-only">
        {copied ? "SKU copiado al portapapeles" : ""}
      </p>
    </div>
  );
}
