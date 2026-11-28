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

export type ValoresDeDireccion = {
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

export function CamposDeDireccion({
  valores,
  alCambiar,
  errores,
  idBase,
}: {
  valores: ValoresDeDireccion;
  alCambiar: (cambios: Partial<ValoresDeDireccion>) => void;
  errores: Partial<Record<string, string>>;
  /** Prefijo de los `id`, para que el formulario sepa a quién enfocar. */
  idBase?: string;
}) {
  const propio = useId();
  const base = idBase ?? propio;
  const esOtra = valores.locality === OTHER_LOCALITY;

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Recibe"
          value={valores.recipientName}
          onValueChange={(v) => alCambiar({ recipientName: v })}
          error={errores.recipientName}
          id={`${base}-recipientName`}
        />
        <Field
          label="Teléfono de quien recibe"
          value={valores.phone}
          onValueChange={(v) => alCambiar({ phone: v })}
          error={errores.phone}
          id={`${base}-phone`}
          type="tel"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_8rem_8rem]">
        <Field
          label="Calle"
          value={valores.street}
          onValueChange={(v) => alCambiar({ street: v })}
          error={errores.street}
          id={`${base}-street`}
        />
        <Field
          label="Altura"
          value={valores.number}
          onValueChange={(v) => alCambiar({ number: v })}
          error={errores.number}
          id={`${base}-number`}
        />
        <Field
          label="Piso / depto."
          value={valores.apartment}
          onValueChange={(v) => alCambiar({ apartment: v })}
          error={errores.apartment}
          id={`${base}-apartment`}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Elegir
          etiqueta="Localidad"
          valor={valores.locality}
          alCambiar={(v) => alCambiar({ locality: v })}
          error={errores.locality}
          id={`${base}-locality`}
        >
          {LOCALITIES.map((l) => (
            <option key={l.name} value={l.name}>
              {l.name}
            </option>
          ))}
          <option value={OTHER_LOCALITY}>Otra localidad cercana</option>
        </Elegir>

        {esOtra ? (
          <>
            <Field
              label="¿Cuál?"
              value={valores.otherLocality}
              onValueChange={(v) => alCambiar({ otherLocality: v })}
              error={errores.otherLocality}
              id={`${base}-otherLocality`}
            />
            <Elegir
              etiqueta="Provincia"
              valor={valores.otherProvince}
              alCambiar={(v) => alCambiar({ otherProvince: v })}
              error={errores.otherProvince}
              id={`${base}-otherProvince`}
            >
              <option value="">Elegí una</option>
              {AREA_PROVINCES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Elegir>
          </>
        ) : null}
      </div>

      <Field
        label="Referencias (opcional)"
        value={valores.notes}
        onValueChange={(v) => alCambiar({ notes: v })}
        error={errores.notes}
        id={`${base}-notes`}
      />
    </div>
  );
}

function Elegir({
  etiqueta,
  valor,
  alCambiar,
  error,
  children,
  id,
}: {
  etiqueta: string;
  valor: string;
  alCambiar: (v: string) => void;
  error?: string;
  children: React.ReactNode;
  id?: string;
}) {
  const propio = useId();
  const idCampo = id ?? propio;

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={idCampo}>{etiqueta}</Label>
      <Select
        id={idCampo}
        value={valor}
        onChange={(e) => alCambiar(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${idCampo}-error` : undefined}
      >
        {children}
      </Select>
      <FieldError id={`${idCampo}-error`}>{error}</FieldError>
    </div>
  );
}

/** En el orden en que se leen: el formulario enfoca el primero que falló. */
export const CAMPOS_DE_DIRECCION = [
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
