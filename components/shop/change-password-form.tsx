"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";

import { usePausedAccount } from "@/components/shop/paused-account";
import { PAUSE_NOTICE_ID } from "@/components/shop/paused-account-id";
import { PasswordField } from "@/components/shop/password-field";
import { RepeatedPassword } from "@/components/shop/repeated-password";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/form-fields";
import { ServerError, useClearServerError } from "@/components/ui/server-error";
import { applyServerErrors } from "@/lib/form";
import { withStrongPassword } from "@/lib/password-strength";
import { changePassword } from "@/modules/users/actions";
import { changePasswordSchema } from "@/modules/users/schemas";

/**
 * Cambiar la contraseña, dando la actual, o definirla si se entró solo con un
 * proveedor social (RF-06). La sesión sola no alcanza: alguien con la cuenta
 * abierta en otro dispositivo podría dejar a la dueña afuera.
 */
export function ChangePasswordForm({
  email,
  firstName,
  lastName,
  hasPassword,
}: {
  email: string;
  firstName: string;
  lastName: string;
  hasPassword: boolean;
}) {
  const [saving, startTransition] = useTransition();
  // Se fija al guardar: definirla da vuelta `hasPassword` al refrescar, y
  // calculado en cada render diría «cambiamos» a quien recién la definió.
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const paused = usePausedAccount();
  const personal = [firstName, lastName, email];
  const form = useForm<
    z.input<typeof changePasswordSchema>,
    unknown,
    z.output<typeof changePasswordSchema>
  >({
    resolver: withStrongPassword(
      zodResolver(changePasswordSchema),
      "newPassword",
      () => personal,
    ),
    defaultValues: { current: "", newPassword: "", repeated: "" },
  });
  useClearServerError(form);
  const { control } = form;

  const save = () => {
    setSuccessMessage(null);

    startTransition(async () => {
      const { current, ...rest } = form.getValues();
      const r = await changePassword({
        ...rest,
        current: hasPassword ? current : undefined,
      });

      if (!r.ok) {
        applyServerErrors(form.setError, r);
        return;
      }

      form.reset();
      setSuccessMessage(
        hasPassword
          ? "Listo, cambiamos tu contraseña."
          : "Listo. Ya podés entrar también con tu email.",
      );
    });
  };

  return (
    <form
      onSubmit={(e) => form.handleSubmit(save)(e)}
      className="flex flex-col gap-5"
      noValidate
    >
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
          <TextField
            control={control}
            name="current"
            id="actual"
            label="Contraseña actual"
            type="password"
            autoComplete="current-password"
          />
        )}

        <PasswordField
          control={control}
          name="newPassword"
          id="nueva"
          label={hasPassword ? "Contraseña nueva" : "Contraseña"}
          userInputs={personal}
        />

        <RepeatedPassword
          control={control}
          original="newPassword"
          id="repetida"
        />

        <ServerError form={form} />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button
            type="submit"
            variant="secondary"
            size="lg"
            className="w-full sm:w-auto"
            // También mientras se mide la contraseña, antes de ir al servidor.
            loading={saving || form.formState.isSubmitting}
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
