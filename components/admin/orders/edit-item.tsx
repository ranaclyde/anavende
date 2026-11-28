"use client";

import { Minus, Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";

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
import {
  increaseItemQuantity,
  removeOrderItem,
  decreaseItemQuantity,
} from "@/modules/orders/actions-admin";
import type { AdminOrderItem } from "@/modules/orders/queries-admin";

/**
 * Subir, bajar y quitar son tres diálogos y no un selector, como en el
 * dominio (`edit.ts`): una compromete stock, otra lo libera, y la tercera
 * puede cancelar la orden.
 */
export function EditRow({
  orderNumber,
  item,
  isOnly,
}: {
  orderNumber: number;
  item: AdminOrderItem;
  /** Si es el único renglón, quitarlo cancela la orden (RF-22). */
  isOnly: boolean;
}) {
  const [open, setOpen] = useState<"subir" | "cantidad" | "quitar" | null>(
    null,
  );

  return (
    // `w-fit` y `ml-auto`: la guía resalta esta caja, y a todo el ancho
    // marcaba un recuadro vacío.
    <div
      data-ayuda="ajustar-renglon"
      // Separados en la tablet: a 2px se tocaban con el mismo dedo.
      className="ml-auto flex w-fit items-center gap-0.5 max-lg:gap-2"
    >
      {/* Subir está siempre, aunque no haya stock: el diálogo dice por qué
          no se puede. */}
      <Button
        variant="tertiary"
        size="icon"
        title="Subir la cantidad"
        onClick={() => setOpen("subir")}
      >
        <Plus aria-hidden />
        <span className="sr-only">Subir la cantidad de {item.name}</span>
      </Button>

      {/* Con una sola unidad no hay a qué bajar. */}
      {item.quantity > 1 ? (
        <Button
          variant="tertiary"
          size="icon"
          title="Bajar la cantidad"
          onClick={() => setOpen("cantidad")}
        >
          <Minus aria-hidden />
          <span className="sr-only">Bajar la cantidad de {item.name}</span>
        </Button>
      ) : null}

      <Button
        variant="destructive-ghost"
        size="icon"
        title="Quitar de la orden"
        onClick={() => setOpen("quitar")}
      >
        <Trash2 aria-hidden />
        <span className="sr-only">Quitar {item.name} de la orden</span>
      </Button>

      {/* `key` con la cantidad: el selector toma `item.cantidad` solo al
          montar, y sin la clave quedaba con el número viejo. */}
      <UploadDialog
        key={`subir-${item.quantity}`}
        open={open === "subir"}
        close={() => setOpen(null)}
        orderNumber={orderNumber}
        item={item}
      />
      <QuantityDialog
        key={`bajar-${item.quantity}`}
        open={open === "cantidad"}
        close={() => setOpen(null)}
        orderNumber={orderNumber}
        item={item}
      />
      <RemoveDialog
        open={open === "quitar"}
        close={() => setOpen(null)}
        orderNumber={orderNumber}
        item={item}
        isOnly={isOnly}
      />
    </div>
  );
}

function describe(item: AdminOrderItem): string {
  return item.color ? `${item.name} (${item.color.toLowerCase()})` : item.name;
}

/**
 * Una variante borrada llega con `available` en `null` (§5.6): se dice, no
 * se inventa un número.
 */
function StockImpact({ item, count }: { item: AdminOrderItem; count: number }) {
  if (item.available === null) {
    return (
      <>
        Ese color ya no está en el catálogo, así que no hay stock que devolver.
      </>
    );
  }

  return (
    <>
      {count === 1 ? "Se libera 1 unidad" : `Se liberan ${count} unidades`}: el
      disponible de {describe(item)} pasa de{" "}
      <strong className="font-medium text-ink">{item.available}</strong> a{" "}
      <strong className="font-medium text-ink">{item.available + count}</strong>
      .
    </>
  );
}

/** Las unidades nuevas van al precio que aceptó el comprador. */
function UploadDialog({
  open,
  close,
  orderNumber,
  item,
}: {
  open: boolean;
  close: () => void;
  orderNumber: number;
  item: AdminOrderItem;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(item.quantity + 1);

  const has = item.available ?? 0;
  const options = Array.from({ length: has }, (_, i) => item.quantity + i + 1);

  function save() {
    setError(null);
    startTransition(async () => {
      const r = await increaseItemQuantity({
        orderNumber,
        itemId: item.id,
        quantity,
      });
      if (!r.ok) {
        // INSUFFICIENT_STOCK si otra orden se llevó las unidades entre medio.
        setError(r.message);
        return;
      }
      notify(
        `${describe(item)} queda en ${quantity} en la orden #${orderNumber}.`,
      );
      close();
    });
  }

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? null : close())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Subir la cantidad de {item.name}</DialogTitle>
          <DialogDescription>
            {item.available === null
              ? "Ese color ya no está en el catálogo, así que no se le pueden sumar unidades."
              : has === 0
                ? `No queda stock disponible de ${describe(item)}, así que no hay unidades para sumar. Cargá stock y volvé a intentar.`
                : `La orden #${orderNumber} tiene ${item.quantity} ${item.quantity === 1 ? "unidad" : "unidades"}. Elegí con cuántas queda: lo que sumes se reserva enseguida.`}
          </DialogDescription>
        </DialogHeader>

        {has > 0 ? (
          <>
            <div className="flex items-center gap-3">
              <label htmlFor="cantidad-mas" className="text-body-sm text-ink">
                Queda con
              </label>
              <Select
                id="cantidad-mas"
                value={quantity}
                onChange={(e) =>
                  setQuantity(Number.parseInt(e.target.value, 10))
                }
                className="w-28"
              >
                {options.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            </div>

            <p className="text-body-sm text-ink-secondary">
              {quantity - item.quantity === 1
                ? "Se reserva 1 unidad"
                : `Se reservan ${quantity - item.quantity} unidades`}
              : el disponible de {describe(item)} pasa de{" "}
              <strong className="font-medium text-ink">{has}</strong> a{" "}
              <strong className="font-medium text-ink">
                {has - (quantity - item.quantity)}
              </strong>
              . Las unidades nuevas van al precio de este renglón.
            </p>

            <CustomerNotice />
          </>
        ) : null}

        {error === null ? null : (
          <p role="alert" className="text-body-sm text-danger">
            {error}
          </p>
        )}

        <DialogFooter>
          <Button variant="tertiary" disabled={isPending} onClick={close}>
            {has > 0 ? "Dejarlo como está" : "Entendido"}
          </Button>
          {has > 0 ? (
            <Button
              variant="brand"
              loading={isPending}
              loadingLabel="Guardando"
              onClick={save}
            >
              Subir a {quantity}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** RF-22: el sistema no le avisa al comprador de los cambios (FA-07). */
export function CustomerNotice() {
  return (
    <p className="rounded-panel-control bg-surface-sunken px-3 py-2 text-caption text-ink-secondary">
      El comprador no recibe ningún aviso: en «Mis compras» va a ver la orden
      cambiada, con el total nuevo. Contale vos por WhatsApp.
    </p>
  );
}

function QuantityDialog({
  open,
  close,
  orderNumber,
  item,
}: {
  open: boolean;
  close: () => void;
  orderNumber: number;
  item: AdminOrderItem;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(item.quantity - 1);

  const options = Array.from({ length: item.quantity - 1 }, (_, i) => i + 1);

  function save() {
    setError(null);
    startTransition(async () => {
      const r = await decreaseItemQuantity({
        orderNumber,
        itemId: item.id,
        quantity,
      });
      if (!r.ok) {
        setError(r.message);
        return;
      }
      // Hay que cerrarlo a mano: el renglón sigue montado y el diálogo
      // quedaría abierto con el número viejo.
      notify(
        `${describe(item)} queda en ${quantity} en la orden #${orderNumber}.`,
      );
      close();
    });
  }

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? null : close())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Bajar la cantidad de {item.name}</DialogTitle>
          <DialogDescription>
            La orden #{orderNumber} tiene {item.quantity} unidades. Elegí con
            cuántas queda; lo que saques vuelve al stock enseguida. Si después
            hacen falta de nuevo, se vuelven a sumar mientras haya stock.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-3">
          <label htmlFor="cantidad-nueva" className="text-body-sm text-ink">
            Queda con
          </label>
          <Select
            id="cantidad-nueva"
            value={quantity}
            // `parseInt`: la regla contra `Number` cuida los montos (§7.1).
            onChange={(e) => setQuantity(Number.parseInt(e.target.value, 10))}
            className="w-28"
          >
            {options.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </Select>
        </div>

        <p className="text-body-sm text-ink-secondary">
          <StockImpact item={item} count={item.quantity - quantity} />
        </p>

        {error === null ? null : (
          <p role="alert" className="text-body-sm text-danger">
            {error}
          </p>
        )}

        <DialogFooter>
          <Button variant="tertiary" disabled={isPending} onClick={close}>
            Dejarlo como está
          </Button>
          <Button
            variant="brand"
            loading={isPending}
            loadingLabel="Guardando"
            onClick={save}
          >
            Bajar a {quantity}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RemoveDialog({
  open,
  close,
  orderNumber,
  item,
  isOnly,
}: {
  open: boolean;
  close: () => void;
  orderNumber: number;
  item: AdminOrderItem;
  isOnly: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function remove() {
    setError(null);
    startTransition(async () => {
      const r = await removeOrderItem({
        orderNumber,
        itemId: item.id,
        // Si otra pestaña lo dejó como el único, `removeItem` se niega en vez
        // de cancelar sola.
        cancelIfLast: isOnly,
      });
      if (!r.ok) {
        setError(r.message);
        return;
      }
      // Casi siempre redundante (el renglón se desmonta), pero no hay que
      // depender del orden en que desmonta React.
      notify(
        isOnly
          ? `Quitaste ${describe(item)}, que era el único renglón: la orden #${orderNumber} quedó cancelada.`
          : `Quitaste ${describe(item)} de la orden #${orderNumber}.`,
      );
      close();
    });
  }

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? null : close())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {isOnly
              ? `Quitar ${item.name} y cancelar la orden #${orderNumber}`
              : `Quitar ${item.name} de la orden #${orderNumber}`}
          </DialogTitle>
          <DialogDescription>
            {isOnly
              ? "Es el único producto de la orden, así que sacarlo la deja vacía y la cancela. No hay vuelta atrás: si después hace falta, se carga de nuevo."
              : "Sale de la orden y el total se recalcula. Volver a ponerlo es agregarlo de nuevo, y para eso tiene que haber stock."}
          </DialogDescription>
        </DialogHeader>

        <p className="text-body-sm text-ink-secondary">
          <StockImpact item={item} count={item.quantity} />
        </p>

        {error === null ? null : (
          <p role="alert" className="text-body-sm text-danger">
            {error}
          </p>
        )}

        <DialogFooter>
          <Button variant="secondary" disabled={isPending} onClick={close}>
            No, dejarlo
          </Button>
          <Button
            variant="destructive-solid"
            loading={isPending}
            loadingLabel="Quitando"
            onClick={remove}
          >
            {isOnly ? "Quitar y cancelar la orden" : "Quitar de la orden"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
