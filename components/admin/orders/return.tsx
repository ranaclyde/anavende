"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Undo2 } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";

import { notify } from "@/components/ui/notice";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TextAreaField } from "@/components/admin/form";
import { ServerError, useClearServerError } from "@/components/ui/server-error";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useActionKey } from "@/components/ui/use-action-key";
import { applyServerErrors } from "@/lib/form";
import { recordReturn } from "@/modules/returns/actions";
import { MAX_REASON_LENGTH, adminReturnInput } from "@/modules/returns/schemas";

/** Sólo si la orden está finalizada y queda algo por devolver (RF-25). */
type RowToReturn = {
  id: string;
  name: string;
  color: string | null;
  quantity: number;
  /** Sólo devoluciones registradas: las anuladas liberan cupo. */
  alreadyReturned: number;
  /** El total, que sube al reponer. `null` si la variante ya no está. */
  stock: number | null;
};

function toReturn(item: RowToReturn): number {
  return item.quantity - item.alreadyReturned;
}

function describe(item: RowToReturn): string {
  return item.color ? `${item.name} (${item.color.toLowerCase()})` : item.name;
}

type Selection = {
  selected: boolean;
  quantity: number;
  restocks: boolean;
  reason: string;
};

export function ReturnFromOrder({
  orderNumber,
  items,
}: {
  orderNumber: number;
  items: RowToReturn[];
}) {
  const [open, setOpen] = useState(false);
  // Se monta de nuevo en cada apertura, para no arrastrar lo de la anterior.
  const [openings, setOpenings] = useState(0);

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => {
          setOpenings((n) => n + 1);
          setOpen(true);
        }}
      >
        <Undo2 aria-hidden />
        Registrar devolución
      </Button>

      <ReturnDialog
        key={openings}
        open={open}
        close={() => setOpen(false)}
        orderNumber={orderNumber}
        items={items}
      />
    </>
  );
}

function ReturnDialog({
  open,
  close,
  orderNumber,
  items,
}: {
  open: boolean;
  close: () => void;
  orderNumber: number;
  items: RowToReturn[];
}) {
  const [isPending, startTransition] = useTransition();
  const sending = useActionKey();
  const form = useForm<
    z.input<typeof adminReturnInput>,
    unknown,
    z.output<typeof adminReturnInput>
  >({
    resolver: zodResolver(adminReturnInput),
    defaultValues: { orderNumber, reason: "", items: [] },
  });
  useClearServerError(form);

  const returnable = items.filter((item) => toReturn(item) > 0);
  const single = returnable.length === 1;

  const [selections, setSelections] = useState<Record<string, Selection>>(() =>
    Object.fromEntries(
      returnable.map((item) => [
        item.id,
        {
          selected: single,
          quantity: toReturn(item),
          restocks: true,
          reason: "",
        },
      ]),
    ),
  );

  // Los renglones no son campos del formulario: elegir uno apaga sus avisos.
  const change = (id: string, changes: Partial<Selection>) => {
    form.clearErrors("items");
    form.clearErrors("root.server");
    setSelections((previews) => ({
      ...previews,
      [id]: { ...previews[id], ...changes },
    }));
  };

  const selectedItems = returnable.filter(
    (item) => selections[item.id]?.selected,
  );
  const restock = selectedItems.filter(
    (item) => selections[item.id].restocks && item.stock !== null,
  );

  const submit = form.handleSubmit((input) => {
    startTransition(async () => {
      const r = await recordReturn({
        ...input,
        idempotencyKey: sending.key,
      });

      if (!r.ok) {
        // `RETURN_EXCEEDS_SOLD` si entre medio se registró otra devolución del
        // mismo renglón.
        // Los renglones son estado local: su error sale arriba.
        applyServerErrors(
          form.setError,
          r,
          (path) => !path.startsWith("items."),
        );
        return;
      }

      sending.renew();
      notify(
        `Registraste la devolución de ${selectedItems.length === 1 ? "1 renglón" : `${selectedItems.length} renglones`} de la orden #${orderNumber}.`,
      );
      close();
    });
  });

  function register() {
    form.setValue(
      "items",
      selectedItems.map((item) => ({
        itemId: item.id,
        quantity: selections[item.id].quantity,
        restocks: selections[item.id].restocks,
        reason: selections[item.id].reason,
      })),
    );
    void submit();
  }

  return (
    // Mientras guarda no se cierra: vuelto a abrir, un segundo envío sin red
    // llevaría otra clave y se registrarían los dos (TS §8.5).
    <Dialog open={open} onOpenChange={(v) => (v || isPending ? null : close())}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            Registrar una devolución de la orden #{orderNumber}
          </DialogTitle>
          <DialogDescription>
            Elegí qué vuelve y cuánto. Por cada producto decidí si vuelve al
            stock —está en condiciones y se puede vender— o no, que es lo que
            pasa con lo defectuoso: se registra igual, pero no suma nada.
          </DialogDescription>
        </DialogHeader>

        <ul className="flex flex-col gap-2">
          {returnable.map((item) => (
            <ReturnedRow
              key={item.id}
              item={item}
              selection={selections[item.id]}
              onlyOne={single}
              onChange={(changes) => change(item.id, changes)}
            />
          ))}
        </ul>

        <FieldError>
          {form.formState.errors.items?.root?.message ??
            form.formState.errors.items?.message}
        </FieldError>

        {restock.length > 0 ? (
          <div className="flex flex-col gap-1">
            <p className="text-body-sm text-ink">Vuelve al stock:</p>
            <ul className="flex flex-col gap-1">
              {restock.map((item) => (
                <li key={item.id} className="text-body-sm text-ink-secondary">
                  {describe(item)}: de{" "}
                  <strong className="font-medium text-ink">{item.stock}</strong>{" "}
                  a{" "}
                  <strong className="font-medium text-ink">
                    {item.stock! + selections[item.id].quantity}
                  </strong>
                  .
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <TextAreaField
          control={form.control}
          name="reason"
          label="Motivo de la devolución"
          maxLength={MAX_REASON_LENGTH}
          className="min-h-16"
          rows={2}
        />

        <ServerError form={form} />

        {/* El sistema no le avisa al comprador (FA-07). */}
        <p className="rounded-panel-control bg-surface-sunken px-3 py-2 text-caption text-ink-secondary">
          El comprador no recibe ningún aviso, y en «Mis compras» va a seguir
          viendo la orden como se entregó. Lo del dinero se arregla por fuera.
        </p>

        <DialogFooter>
          <Button variant="tertiary" disabled={isPending} onClick={close}>
            Todavía no
          </Button>
          <Button
            variant="brand"
            loading={isPending}
            loadingLabel="Registrando"
            onClick={register}
          >
            Registrar la devolución
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** La cantidad y el destino sólo se ven si el renglón está elegido. */
function ReturnedRow({
  item,
  selection,
  onlyOne,
  onChange,
}: {
  item: RowToReturn;
  selection: Selection;
  onlyOne: boolean;
  onChange: (changes: Partial<Selection>) => void;
}) {
  const id = useId();
  const remaining = toReturn(item);

  return (
    <li className="flex flex-col gap-2 rounded-panel-card border border-border p-3">
      <div className="flex items-start gap-2.5">
        <Checkbox
          id={id}
          checked={selection.selected}
          // Con un solo renglón, desmarcarlo dejaría una devolución vacía.
          disabled={onlyOne}
          onCheckedChange={(v) => onChange({ selected: v === true })}
          className="mt-0.5"
        />
        <div className="flex min-w-0 flex-col gap-0.5">
          <label htmlFor={id} className="text-body-sm font-medium text-ink">
            {describe(item)}
          </label>
          <span className="text-caption text-ink-secondary">
            {item.quantity === 1
              ? "1 unidad vendida"
              : `${item.quantity} unidades vendidas`}
            {item.alreadyReturned > 0
              ? ` · ${item.alreadyReturned} ya devuelta${item.alreadyReturned === 1 ? "" : "s"}, quedan ${remaining}`
              : ""}
          </span>
        </div>
      </div>

      {selection.selected ? (
        <div className="flex flex-col gap-2 pl-6.5">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label
                htmlFor={`${id}-cantidad`}
                className="text-body-sm text-ink-secondary"
              >
                Vuelven
              </label>
              <Select
                id={`${id}-cantidad`}
                value={selection.quantity}
                onChange={(e) =>
                  onChange({ quantity: Number.parseInt(e.target.value, 10) })
                }
                className="w-20"
              >
                {Array.from({ length: remaining }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            </div>

            <div className="flex items-center gap-2">
              <Checkbox
                id={`${id}-repone`}
                checked={selection.restocks}
                // Variante borrada (§5.6): se registra igual, para RF-28,
                // pero no hay stock que reponer.
                disabled={item.stock === null}
                onCheckedChange={(v) => onChange({ restocks: v === true })}
              />
              <label
                htmlFor={`${id}-repone`}
                className="text-body-sm text-ink-secondary"
              >
                {item.stock === null
                  ? "Ya no está en el catálogo: no hay stock que sumar"
                  : "Vuelve al stock"}
              </label>
            </div>
          </div>

          {/* El motivo del renglón, sólo cuando no repone. */}
          {!selection.restocks && item.stock !== null ? (
            <Input
              value={selection.reason}
              onChange={(e) => onChange({ reason: e.target.value })}
              maxLength={MAX_REASON_LENGTH}
              placeholder="Qué le pasó: llegó con la pantalla rota…"
              aria-label={`Por qué no vuelve al stock ${describe(item)}`}
            />
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
