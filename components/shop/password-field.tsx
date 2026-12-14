"use client";

import { useEffect, useId, useState } from "react";
import {
  Controller,
  type Control,
  type FieldPath,
  type FieldValues,
} from "react-hook-form";

import {
  Field as FieldBox,
  FieldDescription,
  FieldError as FormFieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  loadStrength,
  type PasswordLevel,
  rate,
} from "@/lib/password-strength";
import { cn } from "@/lib/utils";

const LEVELS: Record<
  PasswordLevel,
  { label: string; filled: number; text: string; bar: string }
> = {
  weak: { label: "Débil", filled: 1, text: "text-warning", bar: "bg-warning" },
  strong: {
    label: "Segura",
    filled: 2,
    text: "text-success",
    bar: "bg-success",
  },
  "very-strong": {
    label: "Muy segura",
    filled: 3,
    text: "text-success",
    bar: "bg-success",
  },
};

/**
 * El campo para elegir una contraseña: dice qué tan segura es mientras se
 * escribe (#267). Débil es un aviso, no un error: el error aparece al enviar,
 * con `withStrongPassword` en el resolver del formulario.
 */
export function PasswordField<
  T extends FieldValues,
  O extends FieldValues = T,
>({
  control,
  name,
  label,
  id,
  userInputs,
}: {
  control: Control<T, unknown, O>;
  name: FieldPath<T>;
  label: React.ReactNode;
  id?: string;
  /** Nombre, email: lo que nadie debería usar de contraseña. */
  userInputs?: string[];
}) {
  const own = useId();
  const fieldId = id ?? `${own}-${name}`;

  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const password = String(field.value ?? "");
        const invalid = fieldState.invalid;
        const described = [
          password ? `${fieldId}-nivel` : invalid ? null : `${fieldId}-ayuda`,
          invalid ? `${fieldId}-error` : null,
        ].filter(Boolean);

        return (
          <FieldBox>
            <FieldLabel htmlFor={fieldId}>{label}</FieldLabel>
            <Input
              {...field}
              value={password}
              id={fieldId}
              type="password"
              autoComplete="new-password"
              aria-invalid={invalid || undefined}
              aria-describedby={described.join(" ") || undefined}
              // Los diccionarios se traen al entrar al campo, no con la página.
              onFocus={() => void loadStrength().catch(() => undefined)}
            />
            {password ? (
              <Strength
                id={`${fieldId}-nivel`}
                password={password}
                userInputs={userInputs}
              />
            ) : invalid ? null : (
              <FieldDescription id={`${fieldId}-ayuda`}>
                Al menos 8 caracteres.
              </FieldDescription>
            )}
            <FormFieldError
              id={`${fieldId}-error`}
              errors={[fieldState.error]}
            />
          </FieldBox>
        );
      }}
    />
  );
}

function Strength({
  id,
  password,
  userInputs,
}: {
  id: string;
  password: string;
  userInputs?: string[];
}) {
  const [result, setResult] = useState<Awaited<ReturnType<typeof rate>> | null>(
    null,
  );
  const inputsKey = userInputs?.join("\n") ?? "";

  useEffect(() => {
    let current = true;
    rate(password, inputsKey ? inputsKey.split("\n") : []).then(
      (r) => current && setResult(r),
      // Sin el medidor no hay indicador; la regla la pone el servidor.
      () => current && setResult(null),
    );
    return () => {
      current = false;
    };
  }, [password, inputsKey]);

  const level = result ? LEVELS[result.level] : null;

  // La región viva está desde la primera tecla, vacía hasta que llega el
  // nivel: insertada ya con texto, los lectores de pantalla no la anuncian.
  return (
    <div id={id} className="flex flex-col gap-1.5">
      {level ? (
        <div aria-hidden className="flex gap-1 pt-0.5">
          {[1, 2, 3].map((n) => (
            <span
              key={n}
              className={cn(
                "h-1 flex-1 rounded-pill transition-colors duration-150",
                n <= level.filled ? level.bar : "bg-border",
              )}
            />
          ))}
        </div>
      ) : null}
      <p role="status" aria-atomic className="text-body-sm text-ink-secondary">
        {level ? (
          <>
            Seguridad:{" "}
            <strong className={cn("font-semibold", level.text)}>
              {level.label}
            </strong>
          </>
        ) : null}
      </p>
      {result?.level === "weak" ? (
        <p className="text-caption text-ink-secondary">
          {advice(result.missing)}
        </p>
      ) : null}
    </div>
  );
}

function advice(missing: number): string {
  if (missing === 1) return "Te falta 1 carácter.";
  if (missing > 1) return `Te faltan ${missing} caracteres.`;
  return "Es fácil de adivinar: sumá otra palabra o hacela más larga.";
}
