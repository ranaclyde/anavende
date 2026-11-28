"use client";

import { UserX } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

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
import { FieldHint, Label } from "@/components/ui/label";
import { readErrors } from "@/lib/form";
import { requestClosure } from "@/modules/users/closure/actions";
import { MAX_REASON_LENGTH } from "@/modules/users/closure/schemas";

const REQUIRED_MESSAGE = "Contanos por qué te querés ir: es obligatorio.";

/**
 * El motivo se valida antes de abrir el diálogo: preguntar «¿seguro?» para
 * después rechazar por un campo vacío es confirmar algo que no iba a pasar.
 */
export function ClosureForm() {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function askConfirmation(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!reason.trim()) {
      setReasonError(REQUIRED_MESSAGE);
      return;
    }
    setReasonError(null);
    setDialogError(null);
    setConfirming(true);
  }

  function confirm() {
    startTransition(async () => {
      const r = await requestClosure({ reason });

      if (r.ok) {
        // El `refresh` trae el aviso de arriba y los controles apagados.
        router.push("/mi-cuenta#baja");
        router.refresh();
        return;
      }

      if (r.code === "VALIDATION") {
        setConfirming(false);
        setReasonError(readErrors<"reason">(r).fields.reason ?? r.message);
        return;
      }

      // Órdenes activas que aparecieron mientras tanto: se dice en el diálogo,
      // que es donde está mirando.
      setDialogError(r.message);
    });
  }

  return (
    <>
      <form
        onSubmit={askConfirmation}
        noValidate
        className="flex flex-col gap-5"
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="motivo">¿Por qué te querés ir?</Label>
          <Textarea
            id="motivo"
            name="reason"
            rows={4}
            maxLength={MAX_REASON_LENGTH}
            required
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (reasonError) setReasonError(null);
            }}
            aria-invalid={!!reasonError || undefined}
            aria-describedby="motivo-ayuda"
          />
          {reasonError ? (
            <FieldError id="motivo-ayuda">{reasonError}</FieldError>
          ) : (
            <FieldHint id="motivo-ayuda">
              Es obligatorio, y nos ayuda a mejorar. Hasta {MAX_REASON_LENGTH}{" "}
              caracteres.
            </FieldHint>
          )}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button type="submit" variant="destructive" size="lg">
            <UserX aria-hidden />
            Pedir la baja
          </Button>
          <Button asChild variant="tertiary" size="lg">
            <Link href="/mi-cuenta">Volver a Mis datos</Link>
          </Button>
        </div>
      </form>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Pedir la baja de tu cuenta?</DialogTitle>
            <DialogDescription>
              Desde ahora vas a poder mirar la tienda, pero no comprar ni hacer
              cambios. Hasta que la procesemos, podés retirar el pedido desde
              «Mis datos».
            </DialogDescription>
          </DialogHeader>

          {dialogError === null ? null : (
            <p role="alert" className="text-body-sm text-danger">
              {dialogError}
            </p>
          )}

          <DialogFooter>
            <Button variant="tertiary" onClick={() => setConfirming(false)}>
              Cancelar
            </Button>
            <Button
              variant="destructive-solid"
              loading={isPending}
              loadingLabel="Pidiendo la baja"
              onClick={confirm}
            >
              Sí, pedir la baja
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
