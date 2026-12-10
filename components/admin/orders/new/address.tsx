"use client";

import { Controller, useWatch, type Control } from "react-hook-form";
import type { z } from "zod";

import { OptionalLabel, TextField } from "@/components/admin/form";
import {
  Field,
  FieldError,
  FieldLabel,
  controlProps,
} from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import type { manualOrderFormInput } from "@/modules/orders/schemas-manual";
import {
  LOCALITIES,
  OTHER_LOCALITY,
  AREA_PROVINCES,
} from "@/modules/users/addresses/constants";

/**
 * No reusa el formulario de direcciones del comprador, a propósito: aquél es
 * un `<form>` con su propio envío; esto es parte de otro formulario.
 */

type OrderControl = Control<
  z.input<typeof manualOrderFormInput>,
  unknown,
  z.output<typeof manualOrderFormInput>
>;

export function AddressFields({
  control,
  baseId,
}: {
  control: OrderControl;
  baseId: string;
}) {
  const locality = useWatch({ control, name: "address.locality" });
  const isOther = locality === OTHER_LOCALITY;

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          control={control}
          name="address.recipientName"
          id={`${baseId}-recipientName`}
          label="Recibe"
        />
        <TextField
          control={control}
          name="address.phone"
          id={`${baseId}-phone`}
          label="Teléfono de quien recibe"
          type="tel"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_8rem_8rem]">
        <TextField
          control={control}
          name="address.street"
          id={`${baseId}-street`}
          label="Calle"
        />
        <TextField
          control={control}
          name="address.number"
          id={`${baseId}-number`}
          label="Altura"
        />
        <TextField
          control={control}
          name="address.apartment"
          id={`${baseId}-apartment`}
          label="Piso / depto."
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Choose
          control={control}
          name="address.locality"
          label="Localidad"
          id={`${baseId}-locality`}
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
            <TextField
              control={control}
              name="address.otherLocality"
              id={`${baseId}-otherLocality`}
              label="¿Cuál?"
            />
            <Choose
              control={control}
              name="address.otherProvince"
              label="Provincia"
              id={`${baseId}-otherProvince`}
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

      <TextField
        control={control}
        name="address.notes"
        id={`${baseId}-notes`}
        label={<OptionalLabel>Referencias</OptionalLabel>}
      />
    </div>
  );
}

function Choose({
  control,
  name,
  label,
  id,
  children,
}: {
  control: OrderControl;
  name: "address.locality" | "address.otherProvince";
  label: string;
  id: string;
  children: React.ReactNode;
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field>
          <FieldLabel htmlFor={id}>{label}</FieldLabel>
          <Select {...field} {...controlProps(id, fieldState.invalid)}>
            {children}
          </Select>
          <FieldError id={`${id}-error`} errors={[fieldState.error]} />
        </Field>
      )}
    />
  );
}
