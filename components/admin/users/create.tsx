"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";

import { CardSection, SaveFooter, SectionCard } from "@/components/admin/card";
import { Field, Option } from "@/components/admin/form";
import { notify } from "@/components/ui/notice";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { type FormErrors, readErrors, NO_ERRORS } from "@/lib/form";
import { createUser } from "@/modules/users/admin/actions";
import {
  ASSIGNABLE_ROLES,
  type AssignableRole,
} from "@/modules/users/admin/schemas";

/**
 * Alta de una cuenta desde el panel — RF-26. No se elige contraseña: al
 * guardar sale el email E3 y la persona elige la suya. El teléfono es
 * obligatorio aunque RF-26 no lo nombre: lo pide RF-05.
 */
export function CreateUser() {
  const router = useRouter();
  const baseId = useId();
  const [saving, startTransition] = useTransition();
  const [errors, setErrors] = useState<FormErrors<CreateField>>(NO_ERRORS);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<AssignableRole>("customer");

  /** Adónde va el foco cuando el envío falla: anunciar el error no es llevar hasta él. */
  const generalError = useRef<HTMLDivElement | null>(null);

  function goToFirstError(nextErrors: FormErrors<CreateField>) {
    const first = FIELDS.find((c) => nextErrors.fields[c]);
    const control = first
      ? document.getElementById(`${baseId}-${first}`)
      : null;

    // Sin campo señalado (un email ya usado) el foco va al mensaje.
    (control ?? generalError.current)?.focus();
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setErrors(NO_ERRORS);

    startTransition(async () => {
      const r = await createUser({
        firstName,
        lastName,
        email,
        phone,
        role,
      });

      if (!r.ok) {
        const nextErrors = readErrors<CreateField>(r);
        setErrors(nextErrors);
        goToFirstError(nextErrors);
        return;
      }

      notify(`Creaste la cuenta de ${firstName.trim()} ${lastName.trim()}.`);
      router.push(`/admin/usuarios/${r.data.id}`);
    });
  }

  const e = errors.fields;

  return (
    // Una sola tarjeta con el botón al pie (DESIGN.md, «Guardar»).
    <form onSubmit={submit} noValidate className="min-w-0">
      <SectionCard id="datos-persona" title="Datos de la persona">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            id={`${baseId}-firstName`}
            label="Nombre"
            value={firstName}
            onValueChange={setFirstName}
            error={e.firstName}
            autoComplete="off"
          />
          <Field
            id={`${baseId}-lastName`}
            label="Apellido"
            value={lastName}
            onValueChange={setLastName}
            error={e.lastName}
            autoComplete="off"
          />
        </div>

        <Field
          id={`${baseId}-email`}
          label="Email"
          type="email"
          value={email}
          onValueChange={setEmail}
          error={e.email}
          hint="No se puede cambiar después."
          autoComplete="off"
        />

        <Field
          id={`${baseId}-phone`}
          label="Teléfono"
          type="tel"
          value={phone}
          onValueChange={setPhone}
          error={e.phone}
          hint="Con característica, por ejemplo 11 5555 5555."
          autoComplete="off"
        />

        <CardSection
          id="rol"
          title="Rol"
          hint="Define a qué puede entrar. Se puede cambiar después desde su ficha."
        >
          <div className="grid gap-2 sm:grid-cols-2">
            {ASSIGNABLE_ROLES.map((option, i) => (
              <Option
                key={option.value}
                id={i === 0 ? `${baseId}-role` : undefined}
                name="rol"
                selected={role === option.value}
                onSelect={() => setRole(option.value)}
                title={option.label}
                detail={option.hint}
              />
            ))}
          </div>
          <FieldError id={`${baseId}-role-error`}>{e.role}</FieldError>
        </CardSection>

        <div ref={generalError} tabIndex={-1} className="outline-none">
          <FieldError>{errors.general}</FieldError>
        </div>

        {/* Cancelar es un enlace: no hace nada, va a otro lado. */}
        <SaveFooter>
          <Button asChild variant="tertiary">
            <Link href="/admin/usuarios">Cancelar</Link>
          </Button>
          <Button
            type="submit"
            variant="brand"
            loading={saving}
            loadingLabel="Creando"
          >
            Crear cuenta y mandar el email
          </Button>
        </SaveFooter>
      </SectionCard>
    </form>
  );
}

type CreateField = "firstName" | "lastName" | "email" | "phone" | "role";

/** En el orden en que se leen en pantalla, que es en el que se corrigen. */
const FIELDS: CreateField[] = [
  "firstName",
  "lastName",
  "email",
  "phone",
  "role",
];
