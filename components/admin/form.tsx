"use client";

import { useId } from "react";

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

/** «(opcional)» en gris al lado de la etiqueta, como en el resto del panel. */
export function OptionalLabel({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}{" "}
      <span className="font-normal text-ink-secondary">(opcional)</span>
    </>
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

// Los campos viven en `components/ui/form-fields.tsx`: los usa también la tienda.
export { TextAreaField, TextField } from "@/components/ui/form-fields";
