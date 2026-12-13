"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";

import { PasswordField } from "@/components/shop/password-field";
import { RepeatedPassword } from "@/components/shop/repeated-password";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ServerError, useClearServerError } from "@/components/ui/server-error";
import { applyServerErrors } from "@/lib/form";
import { withStrongPassword } from "@/lib/password-strength";
import { definePassword } from "@/modules/users/actions";
import { setPasswordSchema } from "@/modules/users/schemas";

/**
 * Definición de una contraseña nueva (RF-05). También es el destino del email
 * E3, cuando la administradora crea una cuenta desde el panel (RF-30).
 */
export function UpdatePasswordForm() {
  const [submitting, startTransition] = useTransition();
  const router = useRouter();
  const form = useForm<
    z.input<typeof setPasswordSchema>,
    unknown,
    z.output<typeof setPasswordSchema>
  >({
    resolver: withStrongPassword(zodResolver(setPasswordSchema), "newPassword"),
    defaultValues: { newPassword: "", repeated: "" },
  });
  useClearServerError(form);

  const save = () => {
    startTransition(async () => {
      const r = await definePassword(form.getValues());

      if (!r.ok) {
        applyServerErrors(form.setError, r);
        return;
      }

      router.push("/mi-cuenta?contrasena=nueva");
      router.refresh();
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Definí tu contraseña</CardTitle>
        <CardDescription>
          Elegí una nueva y quedás dentro de tu cuenta
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(e) => form.handleSubmit(save)(e)}
          className="flex flex-col gap-5"
          noValidate
        >
          <PasswordField
            control={form.control}
            name="newPassword"
            id="password"
            label="Contraseña nueva"
          />

          <RepeatedPassword
            control={form.control}
            original="newPassword"
            id="repetida"
          />

          <ServerError form={form} />

          <Button
            type="submit"
            variant="brand"
            size="lg"
            className="w-full"
            // También mientras se mide la contraseña, antes de ir al servidor.
            loading={submitting || form.formState.isSubmitting}
            loadingLabel="Guardando"
          >
            Guardar contraseña
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
