"use client";

import { UserSearch, X } from "lucide-react";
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
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { searchCustomers } from "@/modules/orders/actions-manual";
import type { CustomerForOrder } from "@/modules/orders/queries-manual";

async function search(q: string) {
  const r = await searchCustomers({ q });
  return r.ok ? r.data.results : [];
}

/**
 * Opcional (RF-24). Lo que completa al elegir queda editable: se guarda el
 * snapshot de este pedido, que puede ser para un tercero.
 */
export function CustomerSearch({
  selected,
  onSelect,
  onRemove,
}: {
  selected: CustomerForOrder | null;
  onSelect: (customer: CustomerForOrder) => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);

  if (selected) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-panel-card border border-border bg-surface-sunken px-3 py-2">
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-body-sm font-medium text-ink">
            {selected.name}
          </span>
          <span className="truncate text-caption text-ink-secondary">
            {selected.email}
          </span>
        </span>
        <Button type="button" variant="tertiary" size="sm" onClick={onRemove}>
          <X aria-hidden />
          Quitar
        </Button>
      </div>
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button
        type="button"
        variant="secondary"
        className="self-start"
        onClick={() => setOpen(true)}
      >
        <UserSearch aria-hidden />
        Asociar una cuenta
      </Button>

      <DialogContent className={DIALOG_HEIGHT}>
        <DialogHeader>
          <DialogTitle>Asociar una cuenta</DialogTitle>
          <DialogDescription>
            Al elegirla se completan los datos que estén vacíos, y la orden le
            aparece en «Mis compras». Si no tiene cuenta, la venta se carga
            igual.
          </DialogDescription>
        </DialogHeader>

        {/* Se desmonta al cerrar, y con eso la búsqueda. */}
        {open ? (
          <Results
            onSelect={(c) => {
              onSelect(c);
              setOpen(false);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function Results({
  onSelect,
}: {
  onSelect: (customer: CustomerForOrder) => void;
}) {
  const [term, setTerm] = useState("");
  const { results, searching } = useSearch(term, search);
  const field = useId();

  return (
    <SearchBody
      field={field}
      label="Buscar una cuenta"
      placeholder="Nombre o email"
      term={term}
      onChange={setTerm}
      searching={searching}
      quantity={results.length}
      initial="Escribí el nombre o el email de la cuenta."
      empty="Nadie con ese nombre o email. La venta se puede cargar igual, sin cuenta."
    >
      {results.map((c) => (
        <li key={c.id} className="border-b border-border last:border-b-0">
          <button
            type="button"
            onClick={() => onSelect(c)}
            className={RESULT_ROW}
          >
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-body-sm text-ink">{c.name}</span>
              <span className="truncate text-caption text-ink-secondary">
                {c.email}
              </span>
            </span>
          </button>
        </li>
      ))}
    </SearchBody>
  );
}
