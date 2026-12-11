"use client";

import {
  Controller,
  useWatch,
  type Control,
  type FieldValues,
  type Path,
} from "react-hook-form";

import {
  Field,
  FieldError,
  FieldLabel,
  controlProps,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export const MISMATCH = "Las dos contraseñas tienen que ser iguales.";

/**
 * «Repetila»: la excepción de DR §6.6. Se compara mientras se escribe, desde
 * el principio, y no espera al envío: es la única forma de saber que se tipeó
 * mal lo que no se ve.
 */
export function RepeatedPassword<T extends FieldValues & { repeated: string }>({
  control,
  original,
  id,
}: {
  control: Control<T, unknown, unknown>;
  /** El campo con el que se compara. */
  original: Path<T>;
  id: string;
}) {
  const first = useWatch({ control, name: original }) as string;
  const repeated = useWatch({ control, name: "repeated" as Path<T> }) as string;
  const mismatch = repeated.length > 0 && first !== repeated;

  return (
    <Controller
      control={control}
      name={"repeated" as Path<T>}
      render={({ field, fieldState }) => {
        // La comparación manda sobre la del envío: después de guardar solo se
        // revalida el campo que se edita, y corregir la primera no tocaría
        // a esta.
        const own = fieldState.error?.message;
        const message = mismatch
          ? MISMATCH
          : own === MISMATCH
            ? undefined
            : own;
        return (
          <Field>
            <FieldLabel htmlFor={id}>Repetila</FieldLabel>
            <Input
              {...field}
              value={field.value ?? ""}
              type="password"
              autoComplete="new-password"
              {...controlProps(id, Boolean(message))}
            />
            <FieldError id={`${id}-error`}>{message}</FieldError>
          </Field>
        );
      }}
    />
  );
}
