"use client";

import { useId } from "react";

import { Field } from "@/components/admin/form";
import { FieldError } from "@/components/ui/field-error";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  LOCALITIES,
  OTHER_LOCALITY,
  AREA_PROVINCES,
} from "@/modules/users/addresses/constants";

/**
 * No reusa el formulario de direcciones del comprador, a propósito: aquél es
 * un `<form>` con su propio envío; esto es parte de otro formulario.
 */

export type AddressValues = {
  recipientName: string;
  phone: string;
  street: string;
  number: string;
  apartment: string;
  locality: string;
  otherLocality: string;
  otherProvince: string;
  notes: string;
};

export function AddressFields({
  values,
  onChange,
  errors,
  baseId,
}: {
  values: AddressValues;
  onChange: (changes: Partial<AddressValues>) => void;
  errors: Partial<Record<string, string>>;
  /** Prefijo de los `id`, para que el formulario sepa a quién enfocar. */
  baseId?: string;
}) {
  const own = useId();
  const base = baseId ?? own;
  const isOther = values.locality === OTHER_LOCALITY;

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Recibe"
          value={values.recipientName}
          onValueChange={(v) => onChange({ recipientName: v })}
          error={errors.recipientName}
          id={`${base}-recipientName`}
        />
        <Field
          label="Teléfono de quien recibe"
          value={values.phone}
          onValueChange={(v) => onChange({ phone: v })}
          error={errors.phone}
          id={`${base}-phone`}
          type="tel"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_8rem_8rem]">
        <Field
          label="Calle"
          value={values.street}
          onValueChange={(v) => onChange({ street: v })}
          error={errors.street}
          id={`${base}-street`}
        />
        <Field
          label="Altura"
          value={values.number}
          onValueChange={(v) => onChange({ number: v })}
          error={errors.number}
          id={`${base}-number`}
        />
        <Field
          label="Piso / depto."
          value={values.apartment}
          onValueChange={(v) => onChange({ apartment: v })}
          error={errors.apartment}
          id={`${base}-apartment`}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Choose
          label="Localidad"
          value={values.locality}
          onChange={(v) => onChange({ locality: v })}
          error={errors.locality}
          id={`${base}-locality`}
        >
          {LOCALITIES.map((l) => (
            <option key={l.name} value={l.name}>
              {l.name}
            </option>
          ))}
          <option value={OTHER_LOCALITY}>Otra localidad cercana</option>
        </Choose>

        {isOther ? (
          <>
            <Field
              label="¿Cuál?"
              value={values.otherLocality}
              onValueChange={(v) => onChange({ otherLocality: v })}
              error={errors.otherLocality}
              id={`${base}-otherLocality`}
            />
            <Choose
              label="Provincia"
              value={values.otherProvince}
              onChange={(v) => onChange({ otherProvince: v })}
              error={errors.otherProvince}
              id={`${base}-otherProvince`}
            >
              <option value="">Elegí una</option>
              {AREA_PROVINCES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Choose>
          </>
        ) : null}
      </div>

      <Field
        label="Referencias (opcional)"
        value={values.notes}
        onValueChange={(v) => onChange({ notes: v })}
        error={errors.notes}
        id={`${base}-notes`}
      />
    </div>
  );
}

function Choose({
  label,
  value,
  onChange,
  error,
  children,
  id,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  children: React.ReactNode;
  id?: string;
}) {
  const own = useId();
  const fieldId = id ?? own;

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={fieldId}>{label}</Label>
      <Select
        id={fieldId}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fieldId}-error` : undefined}
      >
        {children}
      </Select>
      <FieldError id={`${fieldId}-error`}>{error}</FieldError>
    </div>
  );
}

/** En el orden en que se leen: el formulario enfoca el primero que falló. */
export const ADDRESS_FIELDS = [
  "recipientName",
  "phone",
  "street",
  "number",
  "apartment",
  "locality",
  "otherLocality",
  "otherProvince",
  "notes",
] as const;
