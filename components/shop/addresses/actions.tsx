"use client";

import { Pencil, Star, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";

import { pauseProps, usePausedAccount } from "@/components/shop/paused-account";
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
  deleteTheAddress,
  makeDefault,
} from "@/modules/users/addresses/actions";

/**
 * Eliminar avisa qué dirección pasa a ser la predeterminada: que cambie sin
 * avisar es un pedido que sale para la casa equivocada.
 */
export function AddressActions({
  id,
  label,
  isDefault,
  nextDefault,
}: {
  id: string;
  label: string;
  isDefault: boolean;
  /** La que toma el lugar si se elimina esta, cuando esta es la predeterminada. */
  nextDefault: string | null;
}) {
  const [isPending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Con la baja pedida la libreta se mira y no se cambia.
  const paused = usePausedAccount();
  const pause = pauseProps(paused);

  function choose() {
    setError(null);
    startTransition(async () => {
      const r = await makeDefault({ id });
      if (!r.ok) setError(r.message);
    });
  }

  function remove() {
    setError(null);
    startTransition(async () => {
      const r = await deleteTheAddress({ id });
      if (r.ok) setConfirming(false);
      else setError(r.message);
    });
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-1">
        {isDefault ? null : (
          <Button
            variant="tertiary"
            size="md"
            disabled={isPending}
            onClick={choose}
            {...pause}
          >
            <Star aria-hidden />
            Usar como predeterminada
            <span className="sr-only"> «{label}»</span>
          </Button>
        )}
        {paused ? (
          // Un enlace no se apaga: se dibuja el botón, apagado y con motivo.
          <Button variant="tertiary" size="md" {...pause}>
            <Pencil aria-hidden />
            Editar
            <span className="sr-only"> «{label}»</span>
          </Button>
        ) : (
          <Button asChild variant="tertiary" size="md">
            <Link href={`/mi-cuenta/direcciones/${id}`}>
              <Pencil aria-hidden />
              Editar
              <span className="sr-only"> «{label}»</span>
            </Link>
          </Button>
        )}
        <Button
          variant="tertiary"
          size="md"
          disabled={isPending}
          onClick={() => setConfirming(true)}
          {...pause}
        >
          <Trash2 aria-hidden />
          Eliminar
          <span className="sr-only"> «{label}»</span>
        </Button>
      </div>

      {error === null || confirming ? null : (
        <p role="alert" className="text-caption text-danger">
          {error}
        </p>
      )}

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Eliminar «{label}»?</DialogTitle>
            <DialogDescription>
              {isDefault && nextDefault
                ? `Es tu dirección predeterminada: «${nextDefault}» pasa a serlo. `
                : null}
              Las compras que ya hiciste con esta dirección no cambian.
            </DialogDescription>
          </DialogHeader>

          {error === null ? null : (
            <p role="alert" className="text-body-sm text-danger">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button variant="tertiary" onClick={() => setConfirming(false)}>
              Cancelar
            </Button>
            <Button
              variant="destructive-solid"
              loading={isPending}
              loadingLabel="Eliminando la dirección"
              onClick={remove}
            >
              Eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
