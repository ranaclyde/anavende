"use client";

import { useId } from "react";
import {
  Controller,
  type Control,
  type ControllerRenderProps,
  type FieldPath,
  type FieldValues,
} from "react-hook-form";

import { Input, Textarea } from "@/components/ui/input";
import {
  Field as FieldBox,
  FieldDescription,
  FieldError as FormFieldError,
  FieldLabel,
  controlProps,
} from "@/components/ui/field";
import { Select } from "@/components/ui/select";

type FieldOf<T extends FieldValues, O extends FieldValues = T> = {
  /** Con su tipo de salida: los esquemas que transforman lo cambian. */
  control: Control<T, unknown, O>;
  name: FieldPath<T>;
  label: React.ReactNode;
  hint?: React.ReactNode;
};

/**
 * Un campo de un formulario de react-hook-form (TS §6.4): el patrón de la
 * guía de shadcn —`Controller` y `Field`— para el caso de todos los días. La
 * ayuda se esconde con error, y el control apunta a lo que se ve.
 */
function ControlledField<T extends FieldValues, O extends FieldValues = T>({
  control,
  name,
  label,
  hint,
  id,
  className,
  render,
}: FieldOf<T, O> & {
  id?: string;
  className?: string;
  render: (
    field: ControllerRenderProps<T, FieldPath<T>>,
    aria: ReturnType<typeof controlProps>,
  ) => React.ReactNode;
}) {
  const own = useId();
  const fieldId = id ?? `${own}-${name}`;

  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <FieldBox className={className}>
          <FieldLabel htmlFor={fieldId}>{label}</FieldLabel>
          {render(
            field,
            controlProps(fieldId, fieldState.invalid, Boolean(hint)),
          )}
          {hint && !fieldState.invalid ? (
            <FieldDescription id={`${fieldId}-ayuda`}>{hint}</FieldDescription>
          ) : null}
          <FormFieldError id={`${fieldId}-error`} errors={[fieldState.error]} />
        </FieldBox>
      )}
    />
  );
}

type NativeProps<C extends React.ElementType> = Omit<
  React.ComponentProps<C>,
  "name" | "value" | "onChange" | "onBlur" | "ref" | "id" | "className"
> & {
  id?: string;
  /** Va al control, como en `Input`; `fieldClassName`, a la caja de todo. */
  className?: string;
  fieldClassName?: string;
};

export function TextField<T extends FieldValues, O extends FieldValues = T>({
  control,
  name,
  label,
  hint,
  id,
  className,
  fieldClassName,
  ...rest
}: FieldOf<T, O> & NativeProps<typeof Input>) {
  return (
    <ControlledField
      {...{ control, name, label, hint, id }}
      className={fieldClassName}
      render={(field, aria) => (
        <Input
          {...rest}
          {...field}
          value={field.value ?? ""}
          className={className}
          {...aria}
        />
      )}
    />
  );
}

export function TextAreaField<
  T extends FieldValues,
  O extends FieldValues = T,
>({
  control,
  name,
  label,
  hint,
  id,
  className,
  fieldClassName,
  ...rest
}: FieldOf<T, O> & NativeProps<typeof Textarea>) {
  return (
    <ControlledField
      {...{ control, name, label, hint, id }}
      className={fieldClassName}
      render={(field, aria) => (
        <Textarea
          {...rest}
          {...field}
          value={field.value ?? ""}
          className={className}
          {...aria}
        />
      )}
    />
  );
}

/** Un `<select>` nativo: las listas cortas y cerradas (DR §6.6). */
export function SelectField<T extends FieldValues, O extends FieldValues = T>({
  control,
  name,
  label,
  hint,
  id,
  className,
  fieldClassName,
  children,
  ...rest
}: FieldOf<T, O> & NativeProps<typeof Select>) {
  return (
    <ControlledField
      {...{ control, name, label, hint, id }}
      className={fieldClassName}
      render={(field, aria) => (
        <Select
          {...rest}
          {...field}
          value={field.value ?? ""}
          className={className}
          {...aria}
        >
          {children}
        </Select>
      )}
    />
  );
}
