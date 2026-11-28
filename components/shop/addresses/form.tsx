"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Input, Textarea } from "@/components/ui/input";
import { FieldHint, Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { readErrors, NO_ERRORS, type FormErrors } from "@/lib/form";
import { cn } from "@/lib/utils";
import {
  saveAddressChanges,
  saveNewAddress,
} from "@/modules/users/addresses/actions";
import {
  LOCALITIES,
  OTHER_LOCALITY,
  AREA_PROVINCES,
} from "@/modules/users/addresses/constants";

type Field =
  | "label"
  | "recipientName"
  | "phone"
  | "street"
  | "number"
  | "apartment"
  | "locality"
  | "otherLocality"
  | "otherProvince"
  | "notes";

export type AddressValues = Record<Field, string>;

/**
 * Cargar o editar una dirección; también lo usa el checkout. Sin provincia ni
 * código postal: se deducen de la localidad, salvo con «Otra localidad cercana».
 */
export function AddressForm({
  id,
  initialValues,
  onSave,
  onCancel,
}: {
  /** Con id, edita esa dirección; sin id, carga una nueva. */
  id?: string;
  initialValues: AddressValues;
  /** Solo al cargar una nueva: en vez de volver a la libreta, avisa el id. */
  onSave?: (id: string) => void;
  /**
   * Cancelar sin navegar. Con `alGuardar` y sin esto no hay «Cancelar»: en el
   * checkout sin direcciones no tiene a dónde volver.
   */
  onCancel?: () => void;
}) {
  const router = useRouter();
  const [saving, startTransition] = useTransition();
  const [errors, setErrors] = useState<FormErrors<Field>>(NO_ERRORS);
  // Controlada solo para mostrar u ocultar los campos de «Otra».
  const [locality, setLocality] = useState(initialValues.locality);
  const isOther = locality === OTHER_LOCALITY;

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const fieldValue = (field: Field) => String(formData.get(field) ?? "");
    setErrors(NO_ERRORS);

    const data = {
      label: fieldValue("label"),
      recipientName: fieldValue("recipientName"),
      phone: fieldValue("phone"),
      street: fieldValue("street"),
      number: fieldValue("number"),
      apartment: fieldValue("apartment"),
      locality,
      otherLocality: isOther ? fieldValue("otherLocality") : "",
      otherProvince: isOther ? fieldValue("otherProvince") : "",
      notes: fieldValue("notes"),
    };

    startTransition(async () => {
      if (id) {
        const r = await saveAddressChanges({ id, ...data });
        if (!r.ok) {
          setErrors(readErrors<Field>(r));
          return;
        }
      } else {
        const r = await saveNewAddress(data);
        if (!r.ok) {
          setErrors(readErrors<Field>(r));
          return;
        }
        if (onSave) {
          onSave(r.data.id);
          return;
        }
      }

      router.push("/mi-cuenta/direcciones");
    });
  };

  const e = errors.fields;

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <TextField
        name="label"
        label="Nombre de la dirección"
        fieldValue={initialValues.label}
        error={e.label}
        hint="Para reconocerla cuando elijas a dónde enviar: Casa, Trabajo…"
        placeholder="Casa"
      />

      <FieldRow>
        <TextField
          name="recipientName"
          label="Quién la recibe"
          fieldValue={initialValues.recipientName}
          error={e.recipientName}
          autoComplete="name"
        />
        <TextField
          name="phone"
          label="Teléfono"
          fieldValue={initialValues.phone}
          error={e.phone}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
        />
      </FieldRow>

      <FieldRow>
        <TextField
          name="street"
          label="Calle"
          fieldValue={initialValues.street}
          error={e.street}
          autoComplete="address-line1"
        />
        <TextField
          name="number"
          label="Altura"
          fieldValue={initialValues.number}
          error={e.number}
          className="sm:max-w-32"
          inputMode="numeric"
        />
      </FieldRow>

      <TextField
        name="apartment"
        label="Piso o departamento (opcional)"
        fieldValue={initialValues.apartment}
        error={e.apartment}
        autoComplete="address-line2"
        placeholder="3° B"
      />

      <div className="flex flex-col gap-2">
        <Label htmlFor="locality">Localidad</Label>
        <Select
          id="locality"
          name="locality"
          value={locality}
          onChange={(ev) => setLocality(ev.target.value)}
          aria-invalid={!!e.locality || undefined}
        >
          <option value="" disabled>
            Elegí la localidad
          </option>
          {LOCALITIES.map((l) => (
            <option key={l.name} value={l.name}>
              {l.name}
            </option>
          ))}
          <option value={OTHER_LOCALITY}>Otra localidad cercana</option>
        </Select>
        {e.locality ? (
          <FieldError>{e.locality}</FieldError>
        ) : (
          <FieldHint>
            Entregamos en Viedma, Carmen de Patagones y alrededores.
          </FieldHint>
        )}
      </div>

      {isOther ? (
        <FieldRow>
          <TextField
            name="otherLocality"
            label="Nombre de la localidad"
            fieldValue={initialValues.otherLocality}
            error={e.otherLocality}
            hint="La entrega se coordina con la vendedora por WhatsApp."
            autoComplete="address-level2"
          />
          <div className="flex flex-1 flex-col gap-2">
            <Label htmlFor="otherProvince">Provincia</Label>
            <Select
              id="otherProvince"
              name="otherProvince"
              defaultValue={initialValues.otherProvince}
              aria-invalid={!!e.otherProvince || undefined}
            >
              <option value="" disabled>
                Elegí la provincia
              </option>
              {AREA_PROVINCES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>
            <FieldError>{e.otherProvince}</FieldError>
          </div>
        </FieldRow>
      ) : null}

      <div className="flex flex-col gap-2">
        <Label htmlFor="notes">Referencias (opcional)</Label>
        <Textarea
          id="notes"
          name="notes"
          defaultValue={initialValues.notes}
          maxLength={200}
          aria-invalid={!!e.notes || undefined}
        />
        {e.notes ? (
          <FieldError>{e.notes}</FieldError>
        ) : (
          <FieldHint>
            Entre qué calles, cómo es la casa, qué timbre tocar.
          </FieldHint>
        )}
      </div>

      <FieldError>{errors.general}</FieldError>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
        <Button
          type="submit"
          variant="brand"
          size="lg"
          className="w-full sm:w-auto"
          loading={saving}
          loadingLabel="Guardando"
        >
          Guardar dirección
        </Button>
        {onCancel ? (
          <Button type="button" variant="tertiary" size="lg" onClick={onCancel}>
            Cancelar
          </Button>
        ) : onSave ? null : (
          <Button asChild variant="tertiary" size="lg">
            <Link href="/mi-cuenta/direcciones">Cancelar</Link>
          </Button>
        )}
      </div>
    </form>
  );
}

function FieldRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:gap-4">{children}</div>
  );
}

function TextField({
  name,
  label,
  fieldValue,
  error,
  hint,
  className,
  ...props
}: {
  name: Field;
  label: string;
  fieldValue: string;
  error?: string;
  hint?: string;
  className?: string;
} & Omit<React.ComponentProps<"input">, "name" | "defaultValue" | "id">) {
  return (
    <div className={cn("flex flex-1 flex-col gap-2", className)}>
      <Label htmlFor={name}>{label}</Label>
      <Input
        id={name}
        name={name}
        defaultValue={fieldValue}
        aria-invalid={!!error || undefined}
        {...props}
      />
      {error ? (
        <FieldError>{error}</FieldError>
      ) : hint ? (
        <FieldHint>{hint}</FieldHint>
      ) : null}
    </div>
  );
}
