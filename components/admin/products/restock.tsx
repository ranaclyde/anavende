"use client";

import { PackagePlus } from "lucide-react";
import { useId, useState, useTransition } from "react";

import { avisar } from "@/components/ui/aviso";
import { Button } from "@/components/ui/button";
import { EsferaDeColor } from "@/components/ui/esfera-de-color";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  readForRestock,
  saveRestock,
} from "@/modules/catalog/variants/actions";
import type { RestockVariant } from "@/modules/catalog/variants/queries";

/** Ver «Reponer desde el listado» en `DESIGN.md`. */
export function RestockStock({
  productId,
  name,
  variants: count,
}: {
  productId: string;
  name: string;
  /** Cuántos colores tiene. */
  variants: number;
}) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<RestockVariant[] | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const id = useId();

  if (count === 0) return null;

  const openDialog = (v: boolean) => {
    setOpen(v);
    setError(null);
    if (!v) return;
    // Se lee al abrir y no con el listado: se repone uno de cuarenta.
    setRows(null);
    startTransition(async () => {
      const r = await readForRestock({ productId });
      if (!r.ok) {
        setError(r.message);
        return;
      }
      setRows(r.data.variants);
      setValues(
        Object.fromEntries(
          r.data.variants.map((v) => [v.id, String(v.stockTotal)]),
        ),
      );
    });
  };

  const change =
    rows?.some((v) => values[v.id] !== String(v.stockTotal)) ?? false;

  const save = () => {
    if (!rows) return;
    setError(null);
    startTransition(async () => {
      const r = await saveRestock({
        productId,
        // `Number.parseInt`: la regla de lint prohíbe `Number` por los montos.
        adjustments: rows.map((v) => ({
          variantId: v.id,
          newTotal: Number.parseInt(values[v.id] || "0", 10),
        })),
      });
      if (!r.ok) {
        setError(r.message);
        return;
      }
      setOpen(false);
      const total = rows.reduce(
        (n, v) => n + Number.parseInt(values[v.id] || "0", 10),
        0,
      );
      // Con el globo cerrado, la fila cambia sin decir por qué (DR §6.15).
      avisar(
        `«${name}» quedó con ${total === 1 ? "1 unidad" : `${total} unidades`} en total.`,
      );
    });
  };

  return (
    <Popover open={open} onOpenChange={openDialog}>
      <PopoverTrigger asChild>
        <Button variant="secondary" size="sm" className="shrink-0">
          <PackagePlus aria-hidden />
          Reponer
          <span className="sr-only">el stock de {name}</span>
        </Button>
      </PopoverTrigger>

      <PopoverContent className="w-80">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-0.5">
            <p className="text-body font-medium text-ink">Reponer stock</p>
            <p className="text-caption text-ink-secondary">
              Es el total de unidades, no lo que queda disponible.
            </p>
          </div>

          {error === null ? null : (
            <p role="alert" className="text-body-sm text-danger">
              {error}
            </p>
          )}

          {rows === null ? (
            <div className="flex flex-col gap-2">
              {[0, 1].map((i) => (
                <div key={i} className="flex items-center gap-2">
                  <Skeleton className="h-5 flex-1" />
                  <Skeleton className="h-10 w-20 rounded-panel-control" />
                </div>
              ))}
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {rows.map((v) => (
                <li key={v.id} className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor={`${id}-${v.id}`}
                      className="flex min-w-0 flex-1 items-center gap-2 text-body-sm text-ink"
                    >
                      {v.colorHex ? (
                        <EsferaDeColor
                          hex={v.colorHex}
                          hex2={v.colorHex2}
                          className="size-4"
                        />
                      ) : null}
                      <span className="truncate">
                        {v.colorName ?? "Sin color"}
                      </span>
                    </label>
                    {/* No `type="number"`: la rueda del mouse cambiaría el
                        stock al scrollear. */}
                    <Input
                      id={`${id}-${v.id}`}
                      inputMode="numeric"
                      value={values[v.id] ?? ""}
                      onChange={(e) =>
                        setValues((v0) => ({
                          ...v0,
                          [v.id]: e.target.value.replace(/[^\d]/g, ""),
                        }))
                      }
                      className="w-20 shrink-0 text-right tabular-nums"
                    />
                  </div>
                  {/* La cuenta: el total escrito y lo disponible del listado
                      no son el mismo número. */}
                  <p
                    className={cn(
                      "pl-6 text-caption tabular-nums",
                      v.available <= 0 ? "text-danger" : "text-ink-secondary",
                    )}
                  >
                    {v.reservedStock === 0
                      ? `${v.available} disponibles`
                      : `${v.reservedStock} reservadas · ${v.available} disponibles`}
                  </p>
                </li>
              ))}
            </ul>
          )}

          <div className="flex items-center justify-end gap-2">
            <Button variant="tertiary" size="sm" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant="brand"
              size="sm"
              disabled={!change}
              loading={isPending && rows !== null}
              loadingLabel="Guardando"
              onClick={save}
            >
              Guardar
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
