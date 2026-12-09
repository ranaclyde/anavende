"use client";

import { useState, useTransition } from "react";

import { Field } from "@/components/admin/form";
import { Button } from "@/components/ui/button";
import { readErrors, NO_ERRORS } from "@/lib/form";
import { localPhone } from "@/lib/phone";
import { saveUserData } from "@/modules/users/admin/actions";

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
  const [errors, setErrors] = useState(NO_ERRORS);
  const [saved, setSaved] = useState(false);

  const [firstName, setFirstName] = useState(user.firstName);
  const [lastName, setLastName] = useState(user.lastName);
  // Sin el `+549`: el campo ya muestra el +54 (`Input`, `type="tel"`).
  const [phone, setPhone] = useState(localPhone(user.phone));

  /**
   * Con qué se compara para saber si hay algo sin guardar: lo que confirmó el
   * servidor, no las props. El esquema normaliza el teléfono, y con las props
   * quedarían cambios pendientes para siempre.
   */
  const [savedInDb, setSavedInDb] = useState({
    firstName: user.firstName,
    lastName: user.lastName,
    phone: localPhone(user.phone),
  });

  const change =
    firstName !== savedInDb.firstName ||
    lastName !== savedInDb.lastName ||
    phone !== savedInDb.phone;

  function save() {
    setErrors(NO_ERRORS);
    setSaved(false);

    startTransition(async () => {
      const r = await saveUserData({
        id: user.id,
        firstName,
        lastName,
        phone,
      });

      if (!r.ok) {
        setErrors(readErrors<"firstName" | "lastName" | "phone">(r));
        return;
      }

      // Los campos muestran lo guardado: el teléfono normalizado, sin el `+549`.
      const savedValues = {
        ...r.data,
        phone: localPhone(r.data.phone ?? null),
      };
      setFirstName(savedValues.firstName);
      setLastName(savedValues.lastName);
      setPhone(savedValues.phone);
      setSavedInDb(savedValues);
      setSaved(true);
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Nombre"
          value={firstName}
          onValueChange={(v) => {
            setFirstName(v);
            setSaved(false);
          }}
          error={errors.fields.firstName}
        />
        <Field
          label="Apellido"
          value={lastName}
          onValueChange={(v) => {
            setLastName(v);
            setSaved(false);
          }}
          error={errors.fields.lastName}
        />
      </div>

      <Field
        label="Teléfono"
        type="tel"
        value={phone}
        onValueChange={(v) => {
          setPhone(v);
          setSaved(false);
        }}
        error={errors.fields.phone}
        hint="Con característica, por ejemplo 11 5555 5555."
      />

      {errors.general === null ? null : (
        <p role="alert" className="text-body-sm text-danger">
          {errors.general}
        </p>
      )}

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
          disabled={!change}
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
