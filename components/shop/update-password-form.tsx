"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { FieldHint, Label } from "@/components/ui/label";
import { readErrors, NO_ERRORS, type FormErrors } from "@/lib/form";
import { definePassword } from "@/modules/users/actions";

type Field = "newPassword" | "repeated";

/**
 * Definición de una contraseña nueva (RF-05). También es el destino del email
 * E3, cuando la administradora crea una cuenta desde el panel (RF-30).
 */
export function UpdatePasswordForm() {
  const [password, setPassword] = useState("");
  const [repeated, setRepeated] = useState("");
  const [errors, setErrors] = useState<FormErrors<Field>>(NO_ERRORS);
  const [submitting, startTransition] = useTransition();
  const router = useRouter();

  const mismatch = repeated.length > 0 && password !== repeated;
  const repeatedError = mismatch
    ? "Las dos contraseñas tienen que ser iguales."
    : errors.fields.repeated;

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    setErrors(NO_ERRORS);

    startTransition(async () => {
      const r = await definePassword({
        newPassword: password,
        repeated,
      });

      if (!r.ok) {
        setErrors(readErrors<Field>(r));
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
        <form onSubmit={save} className="flex flex-col gap-5" noValidate>
          <div className="flex flex-col gap-2">
            <Label htmlFor="password">Contraseña nueva</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              aria-invalid={errors.fields.newPassword ? true : undefined}
              aria-describedby={
                errors.fields.newPassword ? "password-error" : "password-ayuda"
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {errors.fields.newPassword ? (
              <FieldError id="password-error">
                {errors.fields.newPassword}
              </FieldError>
            ) : (
              <FieldHint id="password-ayuda">Al menos 8 caracteres.</FieldHint>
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
              aria-invalid={repeatedError ? true : undefined}
              aria-describedby={repeatedError ? "repetida-error" : undefined}
              value={repeated}
              onChange={(e) => setRepeated(e.target.value)}
            />
            {repeatedError && (
              <FieldError id="repetida-error">{repeatedError}</FieldError>
            )}
          </div>

          <FieldError>{errors.general}</FieldError>

          <Button
            type="submit"
            variant="brand"
            size="lg"
            className="w-full"
            loading={submitting}
            loadingLabel="Guardando"
          >
            Guardar contraseña
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
