"use client";

import { Check, Plus } from "lucide-react";
import { useId, useState } from "react";

import {
  DIALOG_HEIGHT,
  SearchBody,
  RESULT_ROW,
  useSearch,
} from "@/components/admin/orders/new/search";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatMoney } from "@/lib/money";
import { searchVariants } from "@/modules/orders/actions-manual";
import type { VariantForOrder } from "@/modules/orders/queries-manual";

async function search(q: string) {
  const r = await searchVariants({ q });
  return r.ok ? r.data.results : [];
}

/**
 * Lo dado de baja aparece marcado y se puede elegir igual: puede ser la venta
 * del último que quedaba.
 */
export function VariantSearch({
  onSelect,
  inOrder,
  id,
}: {
  onSelect: (variant: VariantForOrder) => void;
  /** Cuántos renglones de cada color ya tiene la orden. */
  inOrder?: ReadonlyMap<string, number>;
  /** Para que quien lo contiene pueda devolverle el foco. */
  id?: string;
}) {
  const [term, setTerm] = useState("");
  const { results, searching } = useSearch(term, search);
  const own = useId();
  const field = id ?? own;

  return (
    <SearchBody
      field={field}
      label="Buscar un producto"
      placeholder="Nombre del producto o marca"
      term={term}
      onChange={setTerm}
      searching={searching}
      quantity={results.length}
      initial="Escribí el nombre del producto o la marca."
      empty={`No hay productos que coincidan con «${term.trim()}».`}
    >
      {results.map((v) => {
        const alreadyThere = inOrder?.get(v.variantId) ?? 0;
        return (
          <li
            key={v.variantId}
            className="border-b border-border last:border-b-0"
          >
            <button
              type="button"
              // Elegir no vacía la búsqueda: se ve «Ya en la orden» y se puede
              // elegir otro color sin volver a escribir.
              onClick={() => onSelect(v)}
              className={RESULT_ROW}
            >
              <span className="flex min-w-0 flex-1 flex-col">
                {/* Sin `truncate`: a 390px se comía el color. */}
                <span className="text-body-sm text-ink">
                  {v.name}
                  {v.color ? (
                    <span className="text-ink-secondary"> · {v.color}</span>
                  ) : null}
                </span>
                <span className="text-caption text-ink-secondary">
                  {v.brand}
                  {v.inactive ? " · dado de baja" : ""}
                </span>
                {alreadyThere > 0 ? (
                  <span className="flex items-center gap-1 text-caption text-success">
                    <Check aria-hidden className="size-3" />
                    Ya en la orden
                    {alreadyThere > 1 ? ` (${alreadyThere} renglones)` : ""}
                  </span>
                ) : null}
              </span>

              <span className="shrink-0 text-right">
                <span className="block text-body-sm text-ink tabular-nums">
                  {formatMoney(v.price)}
                </span>
                <span
                  className={
                    v.available > 0
                      ? "block text-caption text-ink-secondary tabular-nums"
                      : "block text-caption text-danger tabular-nums"
                  }
                >
                  {v.available > 0
                    ? `${v.available} disponible${v.available === 1 ? "" : "s"}`
                    : "sin stock"}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </SearchBody>
  );
}

/** Queda abierto al elegir: una venta a mano suele ser de varios productos. */
export function AddProducts({
  id,
  rows,
  inOrder,
  onSelect,
}: {
  /** Para que el formulario pueda enfocar acá cuando falta un ítem. */
  id?: string;
  rows: number;
  inOrder: ReadonlyMap<string, number>;
  onSelect: (variant: VariantForOrder) => void;
}) {
  const [open, setOpen] = useState(false);
  const [last, setLast] = useState("");

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) setLast("");
      }}
    >
      <Button
        id={id}
        type="button"
        variant="secondary"
        className="self-start"
        onClick={() => setOpen(true)}
        data-ayuda="agregar-productos"
      >
        <Plus aria-hidden />
        Agregar productos
      </Button>

      <DialogContent className={DIALOG_HEIGHT}>
        <DialogHeader>
          <DialogTitle>Agregar productos</DialogTitle>
          <DialogDescription>
            Elegí los que quieras: cada uno se suma a la orden y podés seguir
            buscando. El precio se ajusta después, en la lista.
          </DialogDescription>
        </DialogHeader>

        <VariantSearch
          inOrder={inOrder}
          onSelect={(v) => {
            onSelect(v);
            setLast(
              `Agregaste ${v.name}${v.color ? ` (${v.color.toLowerCase()})` : ""}.`,
            );
          }}
        />

        {/* En una fila también en el teléfono: hay un solo botón. */}
        <DialogFooter className="flex-row items-center justify-between">
          <p aria-live="polite" className="text-body-sm text-ink-secondary">
            {last ||
              (rows === 0
                ? "Todavía no hay productos en la orden."
                : `${rows} ${rows === 1 ? "producto" : "productos"} en la orden.`)}
          </p>
          <Button type="button" variant="brand" onClick={() => setOpen(false)}>
            Listo
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
