"use client";

import { DoorOpen, Undo2 } from "lucide-react";
import { useState, useTransition } from "react";

import { avisar } from "@/components/ui/aviso";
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
  executeAccountClosure,
  revertAccountClosure,
} from "@/modules/users/admin/actions";

/**
 * Ejecutar y revertir la baja de una cuenta — RF-34, RN-13, TS §13.5b. No hay
 * «dar de baja» acá: la baja la pide la persona y la administradora la
 * ejecuta. No pide motivo: ya lo escribió el comprador.
 */
export function AccountClosure({
  id,
  name,
  closed,
}: {
  id: string;
  name: string;
  /** `false` es la baja pedida y sin ejecutar: el único otro caso que se dibuja. */
  closed: boolean;
}) {
  const [open, setOpen] = useState(false);
  /**
   * Qué preguntaba el diálogo al abrirse: si no, se da vuelta mientras se
   * desvanece (ver `BloqueoDeLaCuenta`).
   */
  const [asking, setAsking] = useState<"ejecutar" | "revertir">("ejecutar");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function openDialog() {
    setAsking(closed ? "revertir" : "ejecutar");
    setError(null);
    setNotice(null);
    setOpen(true);
  }

  function execute() {
    setError(null);
    startTransition(async () => {
      const r = await executeAccountClosure({ id });

      if (!r.ok) {
        setError(r.message);
        return;
      }

      // El flotante confirma; la caja de abajo se queda si Auth no respondió,
      // que hay que ir a revisar (DR §6.15).
      avisar(`Diste de baja la cuenta de ${name}.`);

      setNotice(
        r.data.authError
          ? "La cuenta quedó dada de baja y no va a poder hacer nada, pero " +
              "Supabase Auth no respondió: hasta que se resuelva, todavía " +
              "puede iniciar sesión. Ya quedó registrado para revisarlo."
          : null,
      );
      setOpen(false);
    });
  }

  function revert() {
    setError(null);
    startTransition(async () => {
      const r = await revertAccountClosure({ id });

      if (!r.ok) {
        setError(r.message);
        return;
      }

      avisar(`Revertiste la baja de la cuenta de ${name}.`);

      setNotice(
        r.data.authError
          ? "La cuenta volvió en la tienda, pero Supabase Auth no respondió: " +
              "hasta que se resuelva, puede que siga sin poder iniciar " +
              "sesión. Ya quedó registrado para revisarlo."
          : null,
      );
      setOpen(false);
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {notice === null ? null : (
        <p
          role="alert"
          className="rounded-image border border-warning bg-warning-tint p-3 text-body-sm text-ink"
        >
          {notice}
        </p>
      )}

      <div className="flex justify-end">
        <Button
          variant={closed ? "secondary" : "destructive"}
          size="sm"
          onClick={openDialog}
        >
          {closed ? <Undo2 aria-hidden /> : <DoorOpen aria-hidden />}
          {closed ? "Revertir la baja" : "Dar de baja la cuenta"}
        </Button>
      </div>

      <Dialog open={open} onOpenChange={(v) => (v ? null : setOpen(false))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {asking === "revertir"
                ? `¿Devolverle la cuenta a ${name}?`
                : `Dar de baja la cuenta de ${name}`}
            </DialogTitle>
            <DialogDescription>
              {asking === "revertir"
                ? "Va a poder volver a entrar con la misma contraseña de siempre, y con sus compras, sus direcciones y sus favoritos donde los dejó. El pedido de baja se borra: si más adelante se quiere ir otra vez, lo pide de nuevo."
                : `Es lo que ${name} pidió. No va a poder entrar más, y la sesión que tenga abierta se cierra. No se borra nada: sus órdenes y su historial quedan como están, y podés revertirlo desde acá.`}
            </DialogDescription>
          </DialogHeader>

          {asking === "revertir" ? (
            <p className="text-body-sm text-ink-secondary">
              La reversión queda registrada con tu nombre y la fecha, igual que
              la baja.
            </p>
          ) : (
            <p className="text-body-sm text-ink-secondary">
              Al intentar entrar va a leer que su cuenta está dada de baja, no
              que está bloqueada: son dos cosas distintas y se dicen distinto.
            </p>
          )}

          {error === null ? null : (
            <p role="alert" className="text-body-sm text-danger">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button
              variant="secondary"
              disabled={isPending}
              onClick={() => setOpen(false)}
            >
              Dejarlo como está
            </Button>
            {asking === "revertir" ? (
              <Button
                variant="brand"
                loading={isPending}
                loadingLabel="Revirtiendo"
                onClick={revert}
              >
                Sí, devolvérsela
              </Button>
            ) : (
              <Button
                variant="destructive-solid"
                loading={isPending}
                loadingLabel="Dando de baja"
                onClick={execute}
              >
                Sí, darla de baja
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
