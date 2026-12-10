"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Lock, LockOpen } from "lucide-react";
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
import { banAccount, unbanAccount } from "@/modules/users/admin/actions";
import { MAX_REASON_LENGTH, banInput } from "@/modules/users/admin/schemas";

/**
 * Bloquear y desbloquear una cuenta — RF-27, TS §13.5. El motivo se pide en
 * el diálogo y no es una nota interna: es lo que la persona lee al intentar
 * entrar. Sobre la propia cuenta, o una dada de baja, no hay botón sino una
 * explicación.
 */
export function AccountBan({
  id,
  name,
  banned,
  closed,
  isMyAccount,
  isOnlyAdmin,
}: {
  id: string;
  name: string;
  banned: boolean;
  /** Dada de baja no se bloquea: ya no entra. */
  closed: boolean;
  isMyAccount: boolean;
  /** Bloquearla dejaría la tienda sin nadie que entre al panel. */
  isOnlyAdmin: boolean;
}) {
  const [open, setOpen] = useState(false);
  /**
   * Qué preguntaba el diálogo al abrirse, y no `banned` a secas: el estado
   * cambia antes de que el diálogo termine de irse, y mientras se desvanece se
   * daba vuelta y mostraba la pregunta contraria.
   */
  const [asking, setAsking] = useState<"bloquear" | "desbloquear">("bloquear");
  const [notice, setNotice] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const form = useForm<
    z.input<typeof banInput>,
    unknown,
    z.output<typeof banInput>
  >({
    resolver: zodResolver(banInput),
    defaultValues: { id, reason: "" },
  });
  useClearServerError(form);

  function openDialog() {
    setAsking(banned ? "desbloquear" : "bloquear");
    form.reset({ id, reason: "" });
    setNotice(null);
    setOpen(true);
  }

  const ban = form.handleSubmit((input) => {
    startTransition(async () => {
      const r = await banAccount(input);

      if (!r.ok) {
        // La regla de la última administradora no es del campo: va arriba.
        applyServerErrors(form.setError, r);
        return;
      }

      // El flotante confirma; la caja de abajo se queda si Supabase Auth no
      // respondió, que hay que ir a revisar (DR §6.15).
      notify(`Bloqueaste la cuenta de ${name}.`);

      setNotice(
        r.data.authError
          ? "Quedó bloqueada en la tienda y no va a poder hacer nada, pero " +
              "Supabase Auth no respondió: hasta que se resuelva, todavía " +
              "puede iniciar sesión. Ya quedó registrado para revisarlo."
          : null,
      );
      setOpen(false);
    });
  });

  function unban() {
    form.clearErrors();
    startTransition(async () => {
      const r = await unbanAccount({ id });

      if (!r.ok) {
        applyServerErrors(form.setError, r);
        return;
      }

      notify(`Desbloqueaste la cuenta de ${name}.`);

      setNotice(
        r.data.authError
          ? "Quedó desbloqueada en la tienda, pero Supabase Auth no " +
              "respondió: hasta que se resuelva, puede que siga sin poder " +
              "iniciar sesión. Ya quedó registrado para revisarlo."
          : null,
      );
      setOpen(false);
    });
  }

  if (isMyAccount) {
    return (
      <p className="text-body-sm text-ink-secondary">
        Es tu cuenta, así que no la bloqueás vos: te dejaría afuera del panel en
        la pantalla siguiente.
      </p>
    );
  }

  // Sin botón, y dicho: la operación lo rechaza. Lo que sigue estando es
  // revertir la baja.
  if (closed) {
    return (
      <p className="text-body-sm text-ink-secondary">
        Está dada de baja, así que no hace falta bloquearla: ya no puede entrar.
      </p>
    );
  }

  if (isOnlyAdmin && !banned) {
    return (
      <p className="text-body-sm text-ink-secondary">
        Es la única administradora que queda, así que no se puede bloquear: si
        lo hacés, nadie va a poder entrar al panel. Nombrá a otra administradora
        primero.
      </p>
    );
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
          variant={banned ? "secondary" : "destructive"}
          size="sm"
          onClick={openDialog}
        >
          {banned ? <LockOpen aria-hidden /> : <Lock aria-hidden />}
          {banned ? "Desbloquear la cuenta" : "Bloquear la cuenta"}
        </Button>
      </div>

      <Dialog open={open} onOpenChange={(v) => (v ? null : setOpen(false))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {asking === "desbloquear"
                ? `¿Devolverle el acceso a ${name}?`
                : `Bloquear la cuenta de ${name}`}
            </DialogTitle>
            <DialogDescription>
              {asking === "desbloquear"
                ? "Va a poder volver a entrar con la misma contraseña de siempre. Sus compras, su carrito y sus favoritos están donde los dejó."
                : "No va a poder entrar, y al intentarlo va a leer el motivo que escribas acá abajo. Sus órdenes activas siguen su curso: bloquear no cancela nada."}
            </DialogDescription>
          </DialogHeader>

          {asking === "desbloquear" ? (
            <p className="text-body-sm text-ink-secondary">
              El desbloqueo queda registrado con tu nombre y la fecha, igual que
              el bloqueo.
            </p>
          ) : (
            <TextAreaField
              control={form.control}
              name="reason"
              id="motivo-del-bloqueo"
              label="¿Por qué la bloqueás?"
              hint={`Lo va a leer ${name} al intentar entrar. Hasta ${MAX_REASON_LENGTH} caracteres.`}
              rows={3}
              maxLength={MAX_REASON_LENGTH}
              required
            />
          )}

          <ServerError form={form} />

          <DialogFooter>
            <Button
              variant="secondary"
              disabled={isPending}
              onClick={() => setOpen(false)}
            >
              Dejarlo como está
            </Button>
            {asking === "desbloquear" ? (
              <Button
                variant="brand"
                loading={isPending}
                loadingLabel="Desbloqueando"
                onClick={unban}
              >
                Sí, desbloquear
              </Button>
            ) : (
              <Button
                variant="destructive-solid"
                loading={isPending}
                loadingLabel="Bloqueando"
                onClick={ban}
              >
                Sí, bloquear
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
