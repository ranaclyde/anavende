"use client";

import { AlertCircle } from "lucide-react";
import { cva, type VariantProps } from "class-variance-authority";

import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/*
 * El `field` de shadcn/ui, con lo de DR §6.6 y §9: la etiqueta es la nuestra,
 * el error lleva ícono y la ayuda se dibuja como `FieldHint`. Sin
 * `FieldSeparator`, que pedía otro componente y no se usa.
 */

function FieldSet({ className, ...props }: React.ComponentProps<"fieldset">) {
  return (
    <fieldset
      data-slot="field-set"
      className={cn("flex min-w-0 flex-col gap-2", className)}
      {...props}
    />
  );
}

function FieldLegend({ className, ...props }: React.ComponentProps<"legend">) {
  return (
    <legend
      data-slot="field-legend"
      className={cn("mb-1.5 text-body-sm font-medium text-ink", className)}
      {...props}
    />
  );
}

function FieldGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="field-group"
      className={cn("flex w-full flex-col gap-4", className)}
      {...props}
    />
  );
}

const fieldVariants = cva("group/field flex w-full gap-2 admin:gap-1.5", {
  variants: {
    orientation: {
      vertical: "flex-col",
      horizontal: "flex-row items-center gap-2 admin:gap-2",
    },
  },
  defaultVariants: { orientation: "vertical" },
});

function Field({
  className,
  orientation = "vertical",
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof fieldVariants>) {
  return (
    <div
      role="group"
      data-slot="field"
      data-orientation={orientation}
      className={cn(fieldVariants({ orientation }), className)}
      {...props}
    />
  );
}

function FieldContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="field-content"
      className={cn("flex min-w-0 flex-1 flex-col gap-0.5", className)}
      {...props}
    />
  );
}

function FieldLabel(props: React.ComponentProps<typeof Label>) {
  return <Label data-slot="field-label" {...props} />;
}

function FieldDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="field-description"
      className={cn("text-caption text-ink-secondary", className)}
      {...props}
    />
  );
}

/**
 * Un mensaje por campo, como devuelve el servidor: con varios, el primero.
 * Lleva ícono además del color, que nunca es la única señal (DR §9).
 */
function FieldError({
  className,
  children,
  errors,
  ...props
}: React.ComponentProps<"p"> & {
  errors?: Array<{ message?: string } | undefined>;
}) {
  const content = children ?? errors?.find((e) => e?.message)?.message;
  if (!content) return null;

  return (
    <p
      role="alert"
      data-slot="field-error"
      className={cn(
        "flex items-start gap-1.5 text-caption text-danger",
        className,
      )}
      {...props}
    >
      <AlertCircle aria-hidden className="mt-px size-3.5 shrink-0" />
      <span>{content}</span>
    </p>
  );
}

/**
 * Lo que va en el control: el `id` que la etiqueta nombra, `aria-invalid`, y
 * `aria-describedby` al error si lo hay o a la ayuda si no. La ayuda se
 * esconde con error, así que su `id` (`-ayuda`) y el del error (`-error`) no
 * conviven.
 */
function controlProps(
  id: string,
  invalid: boolean,
  hasHint = false,
): {
  id: string;
  "aria-invalid": true | undefined;
  "aria-describedby": string | undefined;
} {
  return {
    id,
    "aria-invalid": invalid || undefined,
    "aria-describedby": invalid
      ? `${id}-error`
      : hasHint
        ? `${id}-ayuda`
        : undefined,
  };
}

export {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  controlProps,
};
