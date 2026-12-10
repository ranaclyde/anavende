"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";

import { TextField } from "@/components/admin/form";
import {
  ServerError,
  useClearServerError,
} from "@/components/admin/server-error";
import { Button } from "@/components/ui/button";
import { applyServerErrors } from "@/lib/form";
import { localPhone } from "@/lib/phone";
import { saveUserData } from "@/modules/users/admin/actions";
import { editUserInput } from "@/modules/users/admin/schemas";

/**
 * Corregir los datos de una cuenta — RF-26. El email no está: lo guarda
 * GoTrue, cambiarlo exige confirmar la dirección nueva y la copia de
 * `user_profiles` quedaría desincronizada. El rol va en su propia tarjeta.
 */
export function EditUserDetails({
  user,
}: {
  user: {
    id: string;
    firstName: string;
    lastName: string;
    phone: string | null;
  };
}) {
  const [saving, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);
  const form = useForm<
    z.input<typeof editUserInput>,
    unknown,
    z.output<typeof editUserInput>
  >({
    resolver: zodResolver(editUserInput),
    defaultValues: {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      // Sin el `+549`: el campo ya muestra el +54 (`Input`, `type="tel"`).
      phone: localPhone(user.phone),
    },
  });
  useClearServerError(form);
  const { control } = form;

  // «Datos guardados» se va al volver a tocar un campo.
  useEffect(
    () =>
      form.subscribe({
        formState: { values: true },
        callback: () => setSaved(false),
      }),
    [form],
  );

  const save = form.handleSubmit(() => {
    // Lo escrito y no la salida del esquema: un teléfono vacío sale como
    // `undefined`, y el servidor lo vuelve a validar como texto.
    const v = form.getValues();
    startTransition(async () => {
      const r = await saveUserData({
        id: v.id,
        firstName: v.firstName,
        lastName: v.lastName,
        phone: v.phone,
      });

      if (!r.ok) {
        applyServerErrors(form.setError, r);
        return;
      }

      // Lo guardado pasa a ser el punto de comparación, con el teléfono
      // normalizado y sin el `+549`: con las props quedarían cambios
      // pendientes para siempre.
      form.reset({
        id: user.id,
        firstName: r.data.firstName,
        lastName: r.data.lastName,
        phone: localPhone(r.data.phone ?? null),
      });
      setSaved(true);
    });
  });

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField control={control} name="firstName" label="Nombre" />
        <TextField control={control} name="lastName" label="Apellido" />
      </div>

      <TextField
        control={control}
        name="phone"
        label="Teléfono"
        type="tel"
        hint="Con característica, por ejemplo 11 5555 5555."
      />

      <ServerError form={form} />

      <div className="flex items-center justify-end gap-3">
        {/* Se anuncia (§9). Desaparece al volver a tocar un campo. */}
        {saved ? (
          <p aria-live="polite" className="text-caption text-success">
            Datos guardados.
          </p>
        ) : null}
        <Button
          variant="brand"
          size="sm"
          disabled={!form.formState.isDirty}
          loading={saving}
          loadingLabel="Guardando"
          onClick={save}
        >
          Guardar datos
        </Button>
      </div>
    </div>
  );
}
