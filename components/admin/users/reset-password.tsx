"use client";

import { KeyRound } from "lucide-react";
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
import { sendPasswordReset } from "@/modules/users/admin/actions";

/**
 * Restablecer la contraseña — RF-26. Manda el mismo email que «¿Olvidaste tu
 * contraseña?» (E2). La contraseña actual sigue funcionando hasta que la
 * persona use el enlace, y el diálogo lo dice.
 */
export function ResetPassword({
  id,
  name,
  email,
}: {
  id: string;
  name: string;
  email: string;
}) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  function send() {
    setError(null);
    startTransition(async () => {
      const r = await sendPasswordReset({ id });
      if (!r.ok) {
        setError(r.message);
        return;
      }
      setSent(true);
    });
  }

  function openDialog() {
    setError(null);
    setSent(false);
    setOpen(true);
  }

  return (
    <>
      <Button variant="secondary" size="sm" onClick={openDialog}>
        <KeyRound aria-hidden />
        Restablecer contraseña
      </Button>

      <Dialog open={open} onOpenChange={(v) => (v ? null : setOpen(false))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {sent
                ? "Email enviado"
                : `Mandarle a ${name} el email para elegir una contraseña nueva`}
            </DialogTitle>
            <DialogDescription>
              {sent
                ? `Le llegó a ${email}. El enlace la lleva a elegir una contraseña nueva; si no lo usa, la que tiene sigue andando.`
                : `Le va a llegar a ${email} el mismo email que sale de «¿Olvidaste tu contraseña?». Vos no ves ni elegís su contraseña.`}
            </DialogDescription>
          </DialogHeader>

          {sent ? null : (
            <p className="text-body-sm text-ink-secondary">
              Mientras tanto su contraseña de ahora sigue funcionando: el enlace
              no la deja afuera de la cuenta.
            </p>
          )}

          {error === null ? null : (
            <p role="alert" className="text-body-sm text-danger">
              {error}
            </p>
          )}

          <DialogFooter>
            {sent ? (
              <Button variant="brand" onClick={() => setOpen(false)}>
                Listo
              </Button>
            ) : (
              <>
                <Button
                  variant="tertiary"
                  disabled={isPending}
                  onClick={() => setOpen(false)}
                >
                  Todavía no
                </Button>
                <Button
                  variant="brand"
                  loading={isPending}
                  loadingLabel="Enviando"
                  onClick={send}
                >
                  Mandar el email
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
