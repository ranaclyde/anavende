"use client";

import { useEffect, useRef } from "react";
import type { FieldErrors, FieldValues, UseFormReturn } from "react-hook-form";

import { FieldError } from "@/components/ui/field";

/**
 * Escribir en cualquier campo apaga el aviso de arriba (DR §6.6): hablaba del
 * intento anterior, no de lo que se está corrigiendo.
 */
export function useClearServerError<T extends FieldValues>(
  form: Pick<UseFormReturn<T>, "subscribe" | "clearErrors" | "getFieldState">,
): void {
  const { subscribe, clearErrors, getFieldState } = form;

  useEffect(
    () =>
      subscribe({
        formState: { values: true },
        callback: () => {
          if (getFieldState("root.server" as never).error) {
            clearErrors("root.server");
          }
        },
      }),
    [subscribe, clearErrors, getFieldState],
  );
}

/**
 * El aviso de arriba, el que no es de ningún campo. Toma el foco al aparecer:
 * anunciar el error no es llevar hasta él.
 */
export function ServerError<T extends FieldValues>({
  form,
  className,
}: {
  form: { formState: { errors: FieldErrors<T> } };
  className?: string;
}) {
  const message = form.formState.errors.root?.server?.message;
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (message) box.current?.focus();
  }, [message]);

  return (
    <div ref={box} tabIndex={-1} className={className ?? "outline-none"}>
      <FieldError>{message}</FieldError>
    </div>
  );
}
