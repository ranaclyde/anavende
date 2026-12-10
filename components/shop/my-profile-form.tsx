"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";

import { usePausedAccount } from "@/components/shop/paused-account";
import { PAUSE_NOTICE_ID } from "@/components/shop/paused-account-id";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/form-fields";
import { ServerError, useClearServerError } from "@/components/ui/server-error";
import { applyServerErrors } from "@/lib/form";
import { saveMyProfile } from "@/modules/users/actions";
import { myProfileSchema } from "@/modules/users/schemas";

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
  const [saved, setSaved] = useState(false);
  const paused = usePausedAccount();
  const form = useForm<
    z.input<typeof myProfileSchema>,
    unknown,
    z.output<typeof myProfileSchema>
  >({
    resolver: zodResolver(myProfileSchema),
    defaultValues: { firstName, lastName, phone },
  });
  useClearServerError(form);
  const { control, subscribe } = form;

  // Un «Listo» a la vista mientras se sigue escribiendo mentiría.
  useEffect(
    () =>
      subscribe({
        formState: { values: true },
        callback: () => setSaved(false),
      }),
    [subscribe],
  );

  const save = () => {
    startTransition(async () => {
      const values = form.getValues();
      const r = await saveMyProfile(values);

      if (!r.ok) {
        applyServerErrors(form.setError, r);
        return;
      }

      form.reset(values);
      setSaved(true);
    });
  };

  return (
    <form
      onSubmit={(e) => form.handleSubmit(save)(e)}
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
          <TextField
            control={control}
            name="firstName"
            id="firstName"
            label="Nombre"
            autoComplete="given-name"
            fieldClassName="flex-1"
          />
          <TextField
            control={control}
            name="lastName"
            id="lastName"
            label="Apellido"
            autoComplete="family-name"
            fieldClassName="flex-1"
          />
        </div>

        <TextField
          control={control}
          name="phone"
          id="phone"
          label="Teléfono"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          hint="Por acá coordinamos la entrega y el pago."
        />

        <ServerError form={form} />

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
