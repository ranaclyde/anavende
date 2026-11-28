"use client";

import { useState, useTransition } from "react";

import { usePausedAccount } from "@/components/shop/paused-account";
import { PAUSE_NOTICE_ID } from "@/components/shop/paused-account-id";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { FieldHint, Label } from "@/components/ui/label";
import { readErrors, NO_ERRORS, type FormErrors } from "@/lib/form";
import { changePassword } from "@/modules/users/actions";

type Field = "current" | "newPassword" | "repeated";

/**
 * Cambiar la contraseña, dando la actual, o definirla si se entró solo con un
 * proveedor social (RF-06). La sesión sola no alcanza: alguien con la cuenta
 * abierta en otro dispositivo podría dejar a la dueña afuera.
 */
export function ChangePasswordForm({
  email,
  hasPassword,
}: {
  email: string;
  hasPassword: boolean;
}) {
  const [saving, startTransition] = useTransition();
  const [errors, setErrors] = useState<FormErrors<Field>>(NO_ERRORS);
  // Se fija al guardar: definirla da vuelta `tieneContrasena` al refrescar, y
  // calculado en cada render diría «cambiamos» a quien recién la definió.
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [repeated, setRepeated] = useState("");
  const paused = usePausedAccount();

  // La única que se valida mientras se escribe (§6.6).
  const mismatch = repeated.length > 0 && newPassword !== repeated;
  const repeatedError = mismatch
    ? "Las dos contraseñas tienen que ser iguales."
    : errors.fields.repeated;

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setErrors(NO_ERRORS);
    setSuccessMessage(null);

    startTransition(async () => {
      const r = await changePassword({
        current: hasPassword ? String(data.get("current") ?? "") : undefined,
        newPassword,
        repeated,
      });

      if (!r.ok) {
        setErrors(readErrors<Field>(r));
        return;
      }

      form.reset();
      setNewPassword("");
      setRepeated("");
      setSuccessMessage(
        hasPassword
          ? "Listo, cambiamos tu contraseña."
          : "Listo. Ya podés entrar también con tu email.",
      );
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      {/* Para que el gestor de contraseñas sepa de qué cuenta es la nueva. */}
      <input
        type="email"
        name="username"
        autoComplete="username"
        value={email}
        readOnly
        hidden
      />

      {/* Con la baja pedida, la contraseña no se cambia. */}
      <fieldset
        disabled={paused}
        aria-describedby={paused ? PAUSE_NOTICE_ID : undefined}
        className="contents"
      >
        {hasPassword && (
          <div className="flex flex-col gap-2">
            <Label htmlFor="actual">Contraseña actual</Label>
            <Input
              id="actual"
              name="current"
              type="password"
              autoComplete="current-password"
              required
              aria-invalid={!!errors.fields.current || undefined}
            />
            <FieldError>{errors.fields.current}</FieldError>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <Label htmlFor="nueva">
            {hasPassword ? "Contraseña nueva" : "Contraseña"}
          </Label>
          <Input
            id="nueva"
            name="newPassword"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            aria-invalid={!!errors.fields.newPassword || undefined}
            aria-describedby="nueva-ayuda"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          {errors.fields.newPassword ? (
            <FieldError id="nueva-ayuda">
              {errors.fields.newPassword}
            </FieldError>
          ) : (
            <FieldHint id="nueva-ayuda">Al menos 8 caracteres.</FieldHint>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="repetida">Repetila</Label>
          <Input
            id="repetida"
            name="repeated"
            type="password"
            autoComplete="new-password"
            required
            aria-invalid={!!repeatedError || undefined}
            aria-describedby={repeatedError ? "repetida-error" : undefined}
            value={repeated}
            onChange={(e) => setRepeated(e.target.value)}
          />
          <FieldError id="repetida-error">{repeatedError}</FieldError>
        </div>

        <FieldError>{errors.general}</FieldError>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button
            type="submit"
            variant="secondary"
            size="lg"
            className="w-full sm:w-auto"
            loading={saving}
            loadingLabel="Guardando"
          >
            {hasPassword ? "Cambiar contraseña" : "Definir contraseña"}
          </Button>
          {successMessage && (
            <p role="status" className="text-body-sm text-success">
              {successMessage}
            </p>
          )}
        </div>
      </fieldset>
    </form>
  );
}
