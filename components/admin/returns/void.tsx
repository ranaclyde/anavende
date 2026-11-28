"use client";

import { Ban } from "lucide-react";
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
import { FieldError } from "@/components/ui/field-error";
import { Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { readErrors } from "@/lib/form";
import { voidReturn } from "@/modules/returns/actions";
import { MAX_REASON_LENGTH } from "@/modules/returns/schemas";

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
  const [error, setError] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const field = useId();

  function submitVoid() {
    setError(null);
    setReasonError(null);

    startTransition(async () => {
      const r = await voidReturn({ returnId, reason });
      if (!r.ok) {
        // `INVALID_ORDER_STATE`: ya la anuló otra pestaña.
        const errors = readErrors<"reason">(r);
        setReasonError(errors.fields.reason ?? null);
        setError(errors.general);
        return;
      }
      notify("Anulaste la devolución.");
      close();
    });
  }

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

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={field}>Motivo de la anulación</Label>
          <Textarea
            id={field}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={MAX_REASON_LENGTH}
            className="min-h-16"
            rows={2}
            aria-describedby={`${field}-ayuda`}
          />
          <p id={`${field}-ayuda`} className="text-caption text-ink-secondary">
            Por ejemplo: «me equivoqué de producto».
          </p>
          <FieldError>{reasonError}</FieldError>
        </div>

        {error === null ? null : (
          <p role="alert" className="text-body-sm text-danger">
            {error}
          </p>
        )}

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
