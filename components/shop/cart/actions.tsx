"use client";

import { Trash2 } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";

import { QuantityPicker } from "@/components/shop/quantity-picker";
import { pauseProps, usePausedAccount } from "@/components/shop/paused-account";
import { PAUSE_NOTICE_ID } from "@/components/shop/paused-account-id";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  changeCartQuantity,
  removeFromCart,
  emptyCart,
} from "@/modules/cart/actions";

// El subtotal y el total no se recalculan en el navegador: la acción refresca
// la página y vuelven calculados por la base, la única que suma montos.

/**
 * La cantidad es optimista: si el servidor la rechaza, `useOptimistic` vuelve
 * solo al valor de verdad al terminar la transición.
 */
export function ItemControls({
  variantId,
  name,
  quantity,
  max,
  removeOnly = false,
}: {
  variantId: string;
  name: string;
  quantity: number;
  /** El tope del selector: lo disponible, sin bajar de lo que ya hay. */
  max: number;
  /** Sin stock o ya no disponible: queda solo «Quitar». */
  removeOnly?: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [shownQuantity, setShownQuantity] = useOptimistic(quantity);
  const [error, setError] = useState<string | null>(null);
  const paused = usePausedAccount();

  function change(n: number) {
    setError(null);
    startTransition(async () => {
      setShownQuantity(n);
      const r = await changeCartQuantity({ variantId, cantidad: n });
      if (!r.ok) setError(r.message);
    });
  }

  function remove() {
    setError(null);
    startTransition(async () => {
      const r = await removeFromCart({ variantId });
      if (!r.ok) setError(r.message);
    });
  }

  return (
    <div className="flex flex-col gap-1">
      {/* El `fieldset` apaga todo lo de adentro sin que `QuantityPicker` sepa de la pausa. */}
      <fieldset
        disabled={paused}
        aria-describedby={paused ? PAUSE_NOTICE_ID : undefined}
        className="contents"
      >
        <div className="flex flex-wrap items-center gap-1">
          {removeOnly ? null : (
            <QuantityPicker
              value={shownQuantity}
              max={max}
              onChange={change}
              label={`Cantidad de ${name}`}
            />
          )}
          <Button
            variant="tertiary"
            size="md"
            disabled={isPending}
            onClick={remove}
          >
            <Trash2 aria-hidden />
            Quitar
            <span className="sr-only"> {name} del carrito</span>
          </Button>
        </div>
      </fieldset>

      {error === null ? null : (
        <p role="alert" className="text-caption text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** Con confirmación, a diferencia de «Quitar»: vaciar no se puede deshacer. */
export function EmptyCartButton({ rowCount }: { rowCount: number }) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const pause = pauseProps(usePausedAccount());

  function empty() {
    setError(null);
    startTransition(async () => {
      const r = await emptyCart({});
      if (r.ok) setOpen(false);
      else setError(r.message);
    });
  }

  return (
    <>
      <Button
        variant="tertiary"
        size="md"
        onClick={() => setOpen(true)}
        {...pause}
      >
        <Trash2 aria-hidden />
        Vaciar el carrito
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Vaciar el carrito?</DialogTitle>
            <DialogDescription>
              {rowCount === 1
                ? "Se quita el producto que agregaste."
                : `Se quitan los ${rowCount} productos que agregaste.`}{" "}
              No se puede deshacer.
            </DialogDescription>
          </DialogHeader>

          {error === null ? null : (
            <p role="alert" className="text-body-sm text-danger">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button variant="tertiary" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant="destructive-solid"
              loading={isPending}
              loadingLabel="Vaciando el carrito"
              onClick={empty}
            >
              Vaciar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
