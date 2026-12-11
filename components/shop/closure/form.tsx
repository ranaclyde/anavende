"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { UserX } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TextAreaField } from "@/components/ui/form-fields";
import { ServerError, useClearServerError } from "@/components/ui/server-error";
import { applyServerErrors } from "@/lib/form";
import { requestClosure } from "@/modules/users/closure/actions";
import {
  closureRequestInput,
  MAX_REASON_LENGTH,
} from "@/modules/users/closure/schemas";

/**
 * El motivo se valida antes de abrir el diálogo: preguntar «¿seguro?» para
 * después rechazar por un campo vacío es confirmar algo que no iba a pasar.
 */
export function ClosureForm() {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const form = useForm<
    z.input<typeof closureRequestInput>,
    unknown,
    z.output<typeof closureRequestInput>
  >({
    resolver: zodResolver(closureRequestInput),
    defaultValues: { reason: "" },
  });
  useClearServerError(form);

  function askConfirmation() {
    setDialogError(null);
    setConfirming(true);
  }

  function confirm() {
    startTransition(async () => {
      const r = await requestClosure(form.getValues());

      if (r.ok) {
        // El `refresh` trae el aviso de arriba y los controles apagados.
        router.push("/mi-cuenta#baja");
        router.refresh();
        return;
      }

      if (r.code === "VALIDATION") {
        setConfirming(false);
        applyServerErrors(form.setError, r);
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
        onSubmit={(e) => form.handleSubmit(askConfirmation)(e)}
        noValidate
        className="flex flex-col gap-5"
      >
        <TextAreaField
          control={form.control}
          name="reason"
          id="motivo"
          label="¿Por qué te querés ir?"
          rows={4}
          maxLength={MAX_REASON_LENGTH}
          hint={`Es obligatorio, y nos ayuda a mejorar. Hasta ${MAX_REASON_LENGTH} caracteres.`}
        />

        <ServerError form={form} />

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
