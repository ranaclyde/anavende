"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Check, X } from "lucide-react";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";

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
import { OptionalLabel, TextAreaField } from "@/components/admin/form";
import {
  ServerError,
  useClearServerError,
} from "@/components/admin/server-error";
import { applyServerErrors } from "@/lib/form";
import {
  cancelOrderFromAdmin,
  finalizeOrderFromAdmin,
} from "@/modules/orders/actions-admin";
import {
  MAX_REASON_LENGTH,
  adminCancelInput,
} from "@/modules/orders/schemas-admin";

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

type RowToResolve = {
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
  const form = useForm<
    z.input<typeof adminCancelInput>,
    unknown,
    z.output<typeof adminCancelInput>
  >({
    resolver: zodResolver(adminCancelInput),
    defaultValues: { orderNumber, reason: "" },
  });
  useClearServerError(form);

  const cancel = form.handleSubmit((input) => {
    startTransition(async () => {
      const r = await cancelOrderFromAdmin(input);
      if (!r.ok) {
        applyServerErrors(form.setError, r);
        return;
      }
      notify(
        `Cancelaste la orden #${orderNumber} y se liberó lo que tenía reservado.`,
      );
      close();
    });
  });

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
        <TextAreaField
          control={form.control}
          name="reason"
          label={<OptionalLabel>Motivo</OptionalLabel>}
          hint={
            customerReadsIt
              ? "Por ejemplo: «sin stock del rojo». El comprador lo puede ver."
              : "Por ejemplo: «no contestó». Queda en el historial."
          }
          maxLength={MAX_REASON_LENGTH}
          // Es una frase, no un párrafo; `field-sizing-content` lo estira.
          className="min-h-16"
          rows={2}
        />

        <ServerError form={form} />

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
