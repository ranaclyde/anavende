"use client";

import { ArrowLeft, Plus } from "lucide-react";
import {
  useId,
  useState,
  useTransition,
  type TransitionStartFunction,
} from "react";
import { flushSync } from "react-dom";

import { CustomerNotice } from "@/components/admin/orders/edit-item";
import { VariantSearch } from "@/components/admin/orders/new/variant-search";
import { DIALOG_HEIGHT } from "@/components/admin/orders/new/search";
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
import { Select } from "@/components/ui/select";
import { useActionKey } from "@/components/ui/use-action-key";
import { formatMoney } from "@/lib/money";
import { addOrderItem } from "@/modules/orders/actions-admin";
import type { VariantForOrder } from "@/modules/orders/queries-manual";

/** Un diálogo con dos pasos: buscar la variante, y después cuántas. */
export function AddToOrder({ orderNumber }: { orderNumber: number }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<VariantForOrder | null>(null);
  const field = useId();
  // Acá y no en el paso de cantidad: mientras guarda, el diálogo no se cierra.
  // Cerrado y vuelto a abrir, un segundo envío sin red llevaría otra clave y
  // se mandarían los dos (TS §8.5).
  const [isPending, startTransition] = useTransition();

  function toggleOpen(v: boolean) {
    if (!v && isPending) return;
    setOpen(v);
    if (!v) setSelected(null);
  }

  return (
    <div className="border-t border-border px-3 py-2">
      <Dialog open={open} onOpenChange={toggleOpen}>
        <Button
          variant="tertiary"
          size="sm"
          className="-ml-3"
          onClick={() => setOpen(true)}
          data-ayuda="agregar-a-la-orden"
        >
          <Plus aria-hidden />
          Agregar un producto
        </Button>

        <DialogContent className={DIALOG_HEIGHT}>
          {/* Un solo título a la vez: Radix les da a los dos el mismo id. */}
          {selected === null ? (
            <DialogHeader>
              <DialogTitle>
                Agregar un producto a la orden #{orderNumber}
              </DialogTitle>
              <DialogDescription>
                Elegí el producto y el color. En el paso siguiente decidís
                cuántas unidades.
              </DialogDescription>
            </DialogHeader>
          ) : null}

          {/* Se esconde y no se desmonta: «Volver» conserva la búsqueda. */}
          <div
            hidden={selected !== null}
            className="flex min-h-0 flex-1 flex-col"
          >
            <VariantSearch id={field} onSelect={setSelected} />
          </div>

          {selected === null ? null : (
            <QuantityStep
              key={selected.variantId}
              orderNumber={orderNumber}
              variant={selected}
              isPending={isPending}
              startTransition={startTransition}
              back={() => {
                // Sincrónico: escondido, el buscador no se puede enfocar.
                flushSync(() => setSelected(null));
                document.getElementById(field)?.focus();
              }}
              onAdd={() => toggleOpen(false)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/**
 * El tope es el disponible leído al buscar; el que decide es el `UPDATE`
 * condicional (TS §8.2), porque otra orden pudo llevarse las unidades.
 */
function QuantityStep({
  orderNumber,
  variant,
  isPending,
  startTransition,
  back,
  onAdd,
}: {
  orderNumber: number;
  variant: VariantForOrder;
  isPending: boolean;
  startTransition: TransitionStartFunction;
  back: () => void;
  onAdd: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const sending = useActionKey();

  const has = variant.available;

  function add() {
    setError(null);
    startTransition(async () => {
      const r = await addOrderItem({
        idempotencyKey: sending.key,
        orderNumber,
        variantId: variant.variantId,
        quantity,
      });
      if (!r.ok) {
        setError(r.message);
        return;
      }
      sending.renew();
      // Avisa porque mueve el stock, que no se ve desde acá.
      notify(
        `Agregaste ${quantity === 1 ? "1 unidad" : `${quantity} unidades`} de ${variant.name}${
          variant.color ? ` (${variant.color.toLowerCase()})` : ""
        } a la orden #${orderNumber}.`,
      );
      onAdd();
    });
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          Agregar {variant.name}
          {variant.color ? ` (${variant.color.toLowerCase()})` : ""} a la orden
          #{orderNumber}
        </DialogTitle>
        <DialogDescription>
          {has === 0
            ? "No queda stock disponible de ese color, así que no se puede agregar. Cargá stock y volvé a intentar."
            : `Entra al precio vigente del catálogo, ${formatMoney(variant.price)} por unidad, y queda congelado en la orden. Si ese producto ya está en la orden, las unidades se suman a su renglón y van al precio de esa línea.`}
        </DialogDescription>
      </DialogHeader>

      {has > 0 ? (
        <>
          <div className="flex items-center gap-3">
            <label htmlFor="cantidad-agregar" className="text-body-sm text-ink">
              Cantidad
            </label>
            <Select
              // El botón que trajo hasta acá desapareció con el buscador.
              autoFocus
              id="cantidad-agregar"
              value={quantity}
              onChange={(e) => setQuantity(Number.parseInt(e.target.value, 10))}
              className="w-28"
            >
              {Array.from({ length: has }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Select>
          </div>

          <p className="text-body-sm text-ink-secondary">
            {quantity === 1
              ? "Se reserva 1 unidad"
              : `Se reservan ${quantity} unidades`}
            : el disponible pasa de{" "}
            <strong className="font-medium text-ink">{has}</strong> a{" "}
            <strong className="font-medium text-ink">{has - quantity}</strong>.
          </p>

          <CustomerNotice />
        </>
      ) : null}

      {error === null ? null : (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      )}

      {/* `mt-auto`: el diálogo tiene alto fijo por el buscador. */}
      <DialogFooter className="mt-auto">
        <Button
          variant="tertiary"
          disabled={isPending}
          onClick={back}
          autoFocus={has === 0}
        >
          <ArrowLeft aria-hidden />
          Volver
        </Button>
        {has > 0 ? (
          <Button
            variant="brand"
            loading={isPending}
            loadingLabel="Agregando"
            onClick={add}
          >
            Agregar a la orden
          </Button>
        ) : null}
      </DialogFooter>
    </>
  );
}
