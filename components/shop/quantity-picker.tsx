"use client";

import { useId } from "react";
import { Minus, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";

/** Selector de cantidad, de la ficha y del carrito. */
export function QuantityPicker({
  value,
  max,
  onChange,
  label = "Cantidad",
}: {
  value: number;
  max: number;
  onChange: (n: number) => void;
  /** Lo que anuncia el lector: en el carrito, «Cantidad» sola no dice de qué. */
  label?: string;
}) {
  const id = useId();
  const clamp = (n: number) => Math.min(Math.max(1, n), max);

  return (
    <div className="flex items-center gap-0.5 rounded-pill border border-border bg-surface p-0.5">
      <Button
        type="button"
        size="icon"
        variant="tertiary"
        disabled={value <= 1}
        onClick={() => onChange(clamp(value - 1))}
      >
        <Minus aria-hidden />
        <span className="sr-only">Quitar uno</span>
      </Button>

      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={1}
        max={max}
        value={value}
        onChange={(e) => {
          const n = Number.parseInt(e.target.value, 10);
          // Un campo vacío se ignora, para no volver a 1 mientras se escribe.
          if (!Number.isNaN(n)) onChange(clamp(n));
        }}
        className="w-10 bg-transparent text-center text-body font-medium tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />

      <Button
        type="button"
        size="icon"
        variant="tertiary"
        disabled={value >= max}
        onClick={() => onChange(clamp(value + 1))}
      >
        <Plus aria-hidden />
        <span className="sr-only">Agregar uno</span>
      </Button>
    </div>
  );
}
