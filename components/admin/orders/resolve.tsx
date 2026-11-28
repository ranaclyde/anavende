"use client";

import { Check, X } from "lucide-react";
import { useId, useState, useTransition } from "react";

import { notify } from "@/components/ui/notice";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  cancelOrderFromAdmin,
  finalizeOrderFromAdmin,
} from "@/modules/orders/actions-admin";
import { MAX_REASON_LENGTH } from "@/modules/orders/schemas-admin";

/**
 * Cada salida mira un contador distinto: finalizar baja el stock real (la
 * reserva ya estaba descontada del disponible); cancelar sube el disponible.
 */
export function ResolveOrder({
  orderNumber,
  items,
  customerReadsIt,
}: {
  orderNumber: number;
  items: RowToResolve[];
  /** Si la orden es de una cuenta, el motivo de la cancelación lo va a leer. */
  customerReadsIt: boolean;
}) {
  const [open, setOpen] = useState<"finalizar" | "cancelar" | null>(null);

  return (
    <div
      data-ayuda="resolver-orden"
      className="flex flex-wrap items-center gap-2"
    >
      <Button variant="brand" size="sm" onClick={() => setOpen("finalizar")}>
        <Check aria-hidden />
        Finalizar
      </Button>

      {/* Contorno pizarra y no rojo: al lado del burdeos, a 7° de matiz, se
          confundían en el teléfono. */}
      <Button
        variant="secondary"
        size="sm"
        className="border-accent text-accent hover:border-accent-hover hover:bg-accent-tint hover:text-accent-hover"
        onClick={() => setOpen("cancelar")}
      >
        <X aria-hidden />
        Cancelar la orden
      </Button>

      <FinishDialog
        open={open === "finalizar"}
        close={() => setOpen(null)}
        orderNumber={orderNumber}
        items={items}
      />
      <CancelDialog
        open={open === "cancelar"}
        close={() => setOpen(null)}
        orderNumber={orderNumber}
        items={items}
        customerReadsIt={customerReadsIt}
      />
    </div>
  );
}

export type RowToResolve = {
  id: string;
  name: string;
  color: string | null;
  quantity: number;
  /** Total − reservado. Lo que sube al cancelar. `null` si la variante no está. */
  available: number | null;
  /** El stock real. Lo que baja al finalizar. `null` si la variante no está. */
  stock: number | null;
};

function describe(item: RowToResolve): string {
  return item.color ? `${item.name} (${item.color.toLowerCase()})` : item.name;
}

/**
 * Una variante borrada (§5.6) llega con el contador en `null`: se dice, no
 * se muestra un cero.
 */
function Impact({
  items,
  counter,
  after,
}: {
  items: RowToResolve[];
  counter: (item: RowToResolve) => number | null;
  after: (current: number, item: RowToResolve) => number;
}) {
  return (
    <ul className="flex flex-col gap-1">
      {items.map((item) => {
        const current = counter(item);

        return (
          <li key={item.id} className="text-body-sm text-ink-secondary">
            {describe(item)}:{" "}
            {current === null ? (
              "ya no está en el catálogo, no hay stock que mover."
            ) : (
              <>
                de <strong className="font-medium text-ink">{current}</strong> a{" "}
                <strong className="font-medium text-ink">
                  {after(current, item)}
                </strong>
                .
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function FinishDialog({
  open,
  close,
  orderNumber,
  items,
}: {
  open: boolean;
  close: () => void;
  orderNumber: number;
  items: RowToResolve[];
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function finish() {
    setError(null);
    startTransition(async () => {
      const r = await finalizeOrderFromAdmin({ orderNumber });
      if (!r.ok) {
        setError(r.message);
        return;
      }
      notify(`La orden #${orderNumber} quedó finalizada.`);
      close();
    });
  }

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? null : close())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Finalizar la orden #{orderNumber}</DialogTitle>
          <DialogDescription>
            Es la orden entregada y cobrada. Queda cerrada: una finalizada no
            vuelve a activa ni se cancela después, y editarla tampoco se puede.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2">
          <p className="text-body-sm text-ink">Se descuenta del stock:</p>
          <Impact
            items={items}
            counter={(item) => item.stock}
            after={(current, item) => current - item.quantity}
          />
          {/* Sin esto, el catálogo parece no haberse enterado (§8.1). */}
          <p className="text-caption text-ink-secondary">
            El disponible no cambia: estas unidades ya estaban reservadas para
            esta orden desde que se hizo.
          </p>
        </div>

        {error === null ? null : (
          <p role="alert" className="text-body-sm text-danger">
            {error}
          </p>
        )}

        <DialogFooter>
          <Button variant="secondary" disabled={isPending} onClick={close}>
            Todavía no
          </Button>
          <Button
            variant="brand"
            loading={isPending}
            loadingLabel="Finalizando"
            onClick={finish}
          >
            Finalizar la orden
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CancelDialog({
  open,
  close,
  orderNumber,
  items,
  customerReadsIt,
}: {
  open: boolean;
  close: () => void;
  orderNumber: number;
  items: RowToResolve[];
  customerReadsIt: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const field = useId();

  function cancel() {
    setError(null);
    startTransition(async () => {
      const r = await cancelOrderFromAdmin({
        orderNumber,
        reason,
      });
      if (!r.ok) {
        setError(r.message);
        return;
      }
      notify(
        `Cancelaste la orden #${orderNumber} y se liberó lo que tenía reservado.`,
      );
      close();
    });
  }

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? null : close())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancelar la orden #{orderNumber}</DialogTitle>
          <DialogDescription>
            El pedido no se entrega y se libera todo lo que tenía reservado. No
            hay vuelta atrás: si después se retoma, hay que cargarlo de nuevo.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2">
          <p className="text-body-sm text-ink">Vuelve al disponible:</p>
          <Impact
            items={items}
            counter={(item) => item.available}
            after={(current, item) => current + item.quantity}
          />
        </div>

        {/* Opcional (RF-23). */}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={field}>Motivo (opcional)</Label>
          <Textarea
            id={field}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={MAX_REASON_LENGTH}
            // Es una frase, no un párrafo; `field-sizing-content` lo estira.
            className="min-h-16"
            rows={2}
            aria-describedby={`${field}-ayuda`}
          />
          <p id={`${field}-ayuda`} className="text-caption text-ink-secondary">
            {customerReadsIt
              ? "Por ejemplo: «sin stock del rojo». El comprador lo puede ver."
              : "Por ejemplo: «no contestó». Queda en el historial."}
          </p>
        </div>

        {error === null ? null : (
          <p role="alert" className="text-body-sm text-danger">
            {error}
          </p>
        )}

        <DialogFooter>
          <Button variant="secondary" disabled={isPending} onClick={close}>
            No, dejarla activa
          </Button>
          <Button
            variant="destructive-solid"
            loading={isPending}
            loadingLabel="Cancelando"
            onClick={cancel}
          >
            Cancelar la orden
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
