"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";

import { CardSection, SaveFooter, SectionCard } from "@/components/admin/card";
import { Field, Option } from "@/components/admin/form";
import { avisar } from "@/components/ui/aviso";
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
export function AltaDeUsuario() {
  const router = useRouter();
  const idBase = useId();
  const [guardando, iniciar] = useTransition();
  const [errores, setErrores] = useState<FormErrors<CampoDelAlta>>(NO_ERRORS);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [rol, setRol] = useState<AssignableRole>("customer");

  /** Adónde va el foco cuando el envío falla: anunciar el error no es llevar hasta él. */
  const errorGeneral = useRef<HTMLDivElement | null>(null);

  function irAlPrimerError(nuevos: FormErrors<CampoDelAlta>) {
    const primero = CAMPOS.find((c) => nuevos.fields[c]);
    const control = primero
      ? document.getElementById(`${idBase}-${primero}`)
      : null;

    // Sin campo señalado (un email ya usado) el foco va al mensaje.
    (control ?? errorGeneral.current)?.focus();
  }

  function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    setErrores(NO_ERRORS);

    iniciar(async () => {
      const r = await createUser({
        firstName,
        lastName,
        email,
        phone,
        role: rol,
      });

      if (!r.ok) {
        const nuevos = readErrors<CampoDelAlta>(r);
        setErrores(nuevos);
        irAlPrimerError(nuevos);
        return;
      }

      avisar(`Creaste la cuenta de ${firstName.trim()} ${lastName.trim()}.`);
      router.push(`/admin/usuarios/${r.data.id}`);
    });
  }

  const e = errores.fields;

  return (
    // Una sola tarjeta con el botón al pie (DESIGN.md, «Guardar»).
    <form onSubmit={enviar} noValidate className="min-w-0">
      <SectionCard id="datos-persona" title="Datos de la persona">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            id={`${idBase}-firstName`}
            label="Nombre"
            value={firstName}
            onValueChange={setFirstName}
            error={e.firstName}
            autoComplete="off"
          />
          <Field
            id={`${idBase}-lastName`}
            label="Apellido"
            value={lastName}
            onValueChange={setLastName}
            error={e.lastName}
            autoComplete="off"
          />
        </div>

        <Field
          id={`${idBase}-email`}
          label="Email"
          type="email"
          value={email}
          onValueChange={setEmail}
          error={e.email}
          hint="No se puede cambiar después."
          autoComplete="off"
        />

        <Field
          id={`${idBase}-phone`}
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
            {ASSIGNABLE_ROLES.map((opcion, i) => (
              <Option
                key={opcion.value}
                id={i === 0 ? `${idBase}-role` : undefined}
                name="rol"
                selected={rol === opcion.value}
                onSelect={() => setRol(opcion.value)}
                title={opcion.label}
                detail={opcion.hint}
              />
            ))}
          </div>
          <FieldError id={`${idBase}-role-error`}>{e.role}</FieldError>
        </CardSection>

        <div ref={errorGeneral} tabIndex={-1} className="outline-none">
          <FieldError>{errores.general}</FieldError>
        </div>

        {/* Cancelar es un enlace: no hace nada, va a otro lado. */}
        <SaveFooter>
          <Button asChild variant="tertiary">
            <Link href="/admin/usuarios">Cancelar</Link>
          </Button>
          <Button
            type="submit"
            variant="brand"
            loading={guardando}
            loadingLabel="Creando"
          >
            Crear cuenta y mandar el email
          </Button>
        </SaveFooter>
      </SectionCard>
    </form>
  );
}

type CampoDelAlta = "firstName" | "lastName" | "email" | "phone" | "role";

/** En el orden en que se leen en pantalla, que es en el que se corrigen. */
const CAMPOS: CampoDelAlta[] = [
  "firstName",
  "lastName",
  "email",
  "phone",
  "role",
];
