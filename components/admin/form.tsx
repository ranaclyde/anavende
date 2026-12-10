"use client";

import { useId } from "react";
import {
  Controller,
  type Control,
  type ControllerRenderProps,
  type FieldPath,
  type FieldValues,
} from "react-hook-form";

import { FieldError } from "@/components/ui/field-error";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Field as FieldBox,
  FieldDescription,
  FieldError as FormFieldError,
  FieldLabel,
  controlProps,
} from "@/components/ui/field";
import { cn } from "@/lib/utils";

/**
 * Un radio de verdad, y la tarjeta es la etiqueta. El `id` va al radio: es lo
 * que se enfoca cuando el servidor rechaza el grupo.
 */
export function Option({
  id,
  ref,
  name,
  selected,
  onSelect,
  title,
  detail,
}: {
  id?: string;
  /** Para que react-hook-form lleve el foco al grupo cuando falla. */
  ref?: React.Ref<HTMLInputElement>;
  name: string;
  selected: boolean;
  onSelect: () => void;
  title: string;
  detail: string;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer gap-2.5 rounded-panel-control border border-border bg-surface p-3",
        "transition-colors duration-150",
        // Lo elegido es pizarra y no burdeos, como la casilla marcada.
        "has-checked:border-accent has-checked:bg-accent-tint",
        "has-focus-visible:shadow-focus",
      )}
    >
      <input
        id={id}
        ref={ref}
        type="radio"
        name={name}
        checked={selected}
        onChange={onSelect}
        className="mt-0.5 size-4 shrink-0 accent-accent"
      />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-body-sm font-medium text-ink">{title}</span>
        <span className="text-caption text-ink-secondary">{detail}</span>
      </span>
    </label>
  );
}

/**
 * Un campo con su etiqueta, su ayuda y su error.
 *
 * El `id` se puede imponer desde afuera para llevar el foco al primer campo
 * que falló. `aria-describedby` apunta al error cuando lo hay, y a la ayuda
 * cuando no: la ayuda se esconde con error.
 */
export function Field({
  label,
  value,
  onValueChange,
  error,
  hint,
  id,
  ...rest
}: {
  label: string;
  value: string;
  onValueChange: (v: string) => void;
  error?: string;
  hint?: string;
} & React.ComponentProps<typeof Input>) {
  const own = useId();
  const fieldId = id ?? own;

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={fieldId}>{label}</Label>
      <Input
        id={fieldId}
        value={value}
        onChange={(ev) => onValueChange(ev.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={
          error ? `${fieldId}-error` : hint ? `${fieldId}-ayuda` : undefined
        }
        {...rest}
      />
      {hint && !error ? (
        <p id={`${fieldId}-ayuda`} className="text-caption text-ink-secondary">
          {hint}
        </p>
      ) : null}
      <FieldError id={`${fieldId}-error`}>{error}</FieldError>
    </div>
  );
}

/** Las secciones de un formulario del panel — DR §3.4.1. */
export function FormSections({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex flex-col divide-y divide-border *:py-6 *:first:pt-0 *:last:pb-0",
        className,
      )}
      {...props}
    />
  );
}

export function FormSection({
  title,
  description,
  action,
  children,
  ...props
}: {
  title?: string;
  description?: React.ReactNode;
  /** Un botón a la derecha del título, como «Elegir». */
  action?: React.ReactNode;
} & React.ComponentProps<"section">) {
  const titleId = useId();

  return (
    <section
      aria-labelledby={title ? titleId : undefined}
      className="flex flex-col gap-5"
      {...props}
    >
      {title ? (
        <div className="-mb-1 flex flex-col gap-1">
          <div className="flex min-h-8 items-center justify-between gap-3">
            <h3 id={titleId} className="text-body-sm font-semibold text-ink">
              {title}
            </h3>
            {action}
          </div>
          {description ? (
            <p className="text-caption text-ink-secondary">{description}</p>
          ) : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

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
