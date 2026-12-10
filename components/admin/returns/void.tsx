"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Ban } from "lucide-react";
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
import { TextAreaField } from "@/components/admin/form";
import {
  ServerError,
  useClearServerError,
} from "@/components/admin/server-error";
import { applyServerErrors } from "@/lib/form";
import { voidReturn } from "@/modules/returns/actions";
import { MAX_REASON_LENGTH, voidReturnInput } from "@/modules/returns/schemas";

export function VoidReturn({
  returnId,
  restocked,
}: {
  returnId: string;
  restocked: { name: string; quantity: number }[];
}) {
  const [open, setOpen] = useState(false);
  const [openings, setOpenings] = useState(0);

  return (
    <>
      {/* Terciario y no contorno rojo: va en cada tarjeta, y el peso lo pone
          el diálogo de confirmación. */}
      <Button
        variant="tertiary"
        size="sm"
        onClick={() => {
          setOpenings((n) => n + 1);
          setOpen(true);
        }}
      >
        <Ban aria-hidden />
        Anular
      </Button>

      <VoidDialog
        key={openings}
        open={open}
        close={() => setOpen(false)}
        returnId={returnId}
        restocked={restocked}
      />
    </>
  );
}

function VoidDialog({
  open,
  close,
  returnId,
  restocked,
}: {
  open: boolean;
  close: () => void;
  returnId: string;
  restocked: { name: string; quantity: number }[];
}) {
  const [isPending, startTransition] = useTransition();
  const form = useForm<
    z.input<typeof voidReturnInput>,
    unknown,
    z.output<typeof voidReturnInput>
  >({
    resolver: zodResolver(voidReturnInput),
    defaultValues: { returnId, reason: "" },
  });
  useClearServerError(form);

  const submitVoid = form.handleSubmit((input) => {
    startTransition(async () => {
      const r = await voidReturn(input);
      if (!r.ok) {
        // `INVALID_ORDER_STATE`: ya la anuló otra pestaña.
        applyServerErrors(form.setError, r);
        return;
      }
      notify("Anulaste la devolución.");
      close();
    });
  });

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? null : close())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Anular esta devolución</DialogTitle>
          <DialogDescription>
            La devolución queda anulada y a la vista, con el motivo que
            escribas. Las unidades vuelven a estar disponibles para devolver,
            así que si hubo un error se carga de nuevo como iba.
          </DialogDescription>
        </DialogHeader>

        {restocked.length > 0 ? (
          <div className="flex flex-col gap-1">
            <p className="text-body-sm text-ink">Sale del stock lo repuesto:</p>
            <ul className="flex flex-col gap-1">
              {restocked.map((item) => (
                <li key={item.name} className="text-body-sm text-ink-secondary">
                  {item.name}:{" "}
                  {item.quantity === 1
                    ? "1 unidad"
                    : `${item.quantity} unidades`}
                  .
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-body-sm text-ink-secondary">
            Esta devolución no había repuesto nada, así que el stock no se
            mueve.
          </p>
        )}

        <TextAreaField
          control={form.control}
          name="reason"
          label="Motivo de la anulación"
          hint="Por ejemplo: «me equivoqué de producto»."
          maxLength={MAX_REASON_LENGTH}
          className="min-h-16"
          rows={2}
        />

        <ServerError form={form} />

        <DialogFooter>
          <Button variant="secondary" disabled={isPending} onClick={close}>
            No, dejarla
          </Button>
          <Button
            variant="destructive-solid"
            loading={isPending}
            loadingLabel="Anulando"
            onClick={submitVoid}
          >
            Anular la devolución
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
