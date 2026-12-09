"use client";

import { useState, useTransition } from "react";

import { usePausedAccount } from "@/components/shop/paused-account";
import { PAUSE_NOTICE_ID } from "@/components/shop/paused-account-id";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { FieldHint, Label } from "@/components/ui/label";
import { readErrors, NO_ERRORS, type FormErrors } from "@/lib/form";
import { saveMyProfile } from "@/modules/users/actions";

type Field = "firstName" | "lastName" | "phone";

/** «Mis datos» (RF-07), con las mismas reglas que el alta. */
export function MyProfileForm({
  firstName,
  lastName,
  phone,
}: {
  firstName: string;
  lastName: string;
  /** Sin el `+549`: así lo escribe la gente, y el esquema lo vuelve a poner. */
  phone: string;
}) {
  const [saving, startTransition] = useTransition();
  const [errors, setErrors] = useState<FormErrors<Field>>(NO_ERRORS);
  const [saved, setSaved] = useState(false);
  const paused = usePausedAccount();

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setErrors(NO_ERRORS);
    setSaved(false);

    startTransition(async () => {
      const r = await saveMyProfile({
        firstName: String(data.get("firstName") ?? ""),
        lastName: String(data.get("lastName") ?? ""),
        phone: String(data.get("phone") ?? ""),
      });

      if (!r.ok) {
        setErrors(readErrors<Field>(r));
        return;
      }

      setSaved(true);
    });
  };

  return (
    <form
      onSubmit={submit}
      // Un «Listo» a la vista mientras se sigue escribiendo mentiría.
      onChange={() => saved && setSaved(false)}
      className="flex flex-col gap-5"
      noValidate
    >
      {/* Con la baja pedida, los datos se ven y no se cambian. */}
      <fieldset
        disabled={paused}
        aria-describedby={paused ? PAUSE_NOTICE_ID : undefined}
        className="contents"
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:gap-4">
          <div className="flex flex-1 flex-col gap-2">
            <Label htmlFor="firstName">Nombre</Label>
            <Input
              id="firstName"
              name="firstName"
              autoComplete="given-name"
              defaultValue={firstName}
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
              defaultValue={lastName}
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
            defaultValue={phone}
            // Sin teléfono en la cuenta (alta con Google) puede quedar vacío.
            required={phone !== ""}
            aria-invalid={!!errors.fields.phone || undefined}
          />
          {errors.fields.phone ? (
            <FieldError>{errors.fields.phone}</FieldError>
          ) : (
            <FieldHint>Por acá coordinamos la entrega y el pago.</FieldHint>
          )}
        </div>

        <FieldError>{errors.general}</FieldError>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button
            type="submit"
            variant="brand"
            size="lg"
            className="w-full sm:w-auto"
            loading={saving}
            loadingLabel="Guardando"
          >
            Guardar cambios
          </Button>
          {saved && (
            <p role="status" className="text-body-sm text-success">
              Listo, guardamos tus datos.
            </p>
          )}
        </div>
      </fieldset>
    </form>
  );
}
