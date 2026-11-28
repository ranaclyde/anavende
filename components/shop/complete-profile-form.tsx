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
import { internalRedirectTarget } from "@/lib/redirect-target";
import { readErrors, NO_ERRORS, type FormErrors } from "@/lib/form";
import { completeProfile } from "@/modules/users/actions";

type Field = "firstName" | "lastName" | "phone";

/**
 * Adivina nombre y apellido del nombre que dio el proveedor. Acá está bien
 * adivinar: solo llena un formulario que la persona puede corregir.
 */
function splitFullName(suggested: string | null) {
  const parts = (suggested ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { name: "", lastName: "" };
  return { name: parts[0], lastName: parts.slice(1).join(" ") };
}

/**
 * Paso que falta tras el primer ingreso con un proveedor social (RF-06):
 * ninguno entrega teléfono, y hasta completarlo no se puede operar.
 */
export function CompleteProfileForm({
  email,
  suggestedName,
  nameParts,
  returnTo,
}: {
  email: string | null;
  suggestedName: string | null;
  /** Nombre y apellido tal como los dio el proveedor, si los dio. */
  nameParts?: { name: string; lastName: string } | null;
  returnTo?: string;
}) {
  const router = useRouter();
  const suggested = nameParts ?? splitFullName(suggestedName);
  const [submitting, startTransition] = useTransition();
  const [errors, setErrors] = useState<FormErrors<Field>>(NO_ERRORS);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setErrors(NO_ERRORS);

    startTransition(async () => {
      const r = await completeProfile({
        firstName: String(data.get("firstName") ?? ""),
        lastName: String(data.get("lastName") ?? ""),
        phone: String(data.get("phone") ?? ""),
      });

      if (!r.ok) {
        setErrors(readErrors<Field>(r));
        return;
      }

      // `//otro.com` también empieza con `/`.
      router.push(internalRedirectTarget(returnTo) ?? "/");
      router.refresh();
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Falta un dato</CardTitle>
        <CardDescription>
          {email
            ? `Entraste como ${email}. Necesitamos tu teléfono para coordinar la entrega.`
            : "Necesitamos tu teléfono para coordinar la entrega."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
          <div className="flex flex-col gap-5 sm:flex-row sm:gap-4">
            <div className="flex flex-1 flex-col gap-2">
              <Label htmlFor="firstName">Nombre</Label>
              <Input
                id="firstName"
                name="firstName"
                autoComplete="given-name"
                defaultValue={suggested.name}
                required
                aria-invalid={!!errors.fields.firstName || undefined}
              />
              <FieldError>{errors.fields.firstName}</FieldError>
            </div>

            <div className="flex flex-1 flex-col gap-2">
              <Label htmlFor="lastName">Apellido</Label>
              <Input
                id="lastName"
                name="lastName"
                autoComplete="family-name"
                defaultValue={suggested.lastName}
                required
                aria-invalid={!!errors.fields.lastName || undefined}
              />
              <FieldError>{errors.fields.lastName}</FieldError>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="phone">Teléfono</Label>
            <Input
              id="phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="11 5555 5555"
              required
              aria-invalid={!!errors.fields.phone || undefined}
            />
            {errors.fields.phone ? (
              <FieldError>{errors.fields.phone}</FieldError>
            ) : (
              <FieldHint>Por acá coordinamos la entrega y el pago.</FieldHint>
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
            Guardar y seguir
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
