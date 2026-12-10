"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import type { z } from "zod";

import { CardSection, SaveFooter, SectionCard } from "@/components/admin/card";
import { Option, TextField } from "@/components/admin/form";
import {
  ServerError,
  useClearServerError,
} from "@/components/admin/server-error";
import { notify } from "@/components/ui/notice";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { applyServerErrors } from "@/lib/form";
import { createUser } from "@/modules/users/admin/actions";
import {
  ASSIGNABLE_ROLES,
  createUserInput,
} from "@/modules/users/admin/schemas";

/**
 * Alta de una cuenta desde el panel — RF-26. No se elige contraseña: al
 * guardar sale el email E3 y la persona elige la suya. El teléfono es
 * obligatorio aunque RF-26 no lo nombre: lo pide RF-05.
 */
export function CreateUser() {
  const router = useRouter();
  const [saving, startTransition] = useTransition();
  const form = useForm<
    z.input<typeof createUserInput>,
    unknown,
    z.output<typeof createUserInput>
  >({
    resolver: zodResolver(createUserInput),
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
      role: "customer",
    },
  });
  useClearServerError(form);
  const { control } = form;

  const submit = form.handleSubmit((input) => {
    startTransition(async () => {
      const r = await createUser(input);

      if (!r.ok) {
        // Sin campo señalado (un email ya usado), el aviso va arriba.
        applyServerErrors(form.setError, r);
        return;
      }

      notify(`Creaste la cuenta de ${input.firstName} ${input.lastName}.`);
      router.push(`/admin/usuarios/${r.data.id}`);
    });
  });

  return (
    // Una sola tarjeta con el botón al pie (DESIGN.md, «Guardar»).
    <form onSubmit={submit} noValidate className="min-w-0">
      <SectionCard id="datos-persona" title="Datos de la persona">
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            control={control}
            name="firstName"
            label="Nombre"
            autoComplete="off"
          />
          <TextField
            control={control}
            name="lastName"
            label="Apellido"
            autoComplete="off"
          />
        </div>

        <TextField
          control={control}
          name="email"
          label="Email"
          type="email"
          hint="No se puede cambiar después."
          autoComplete="off"
        />

        <TextField
          control={control}
          name="phone"
          label="Teléfono"
          type="tel"
          hint="Con característica, por ejemplo 11 5555 5555."
          autoComplete="off"
        />

        <CardSection
          id="rol"
          title="Rol"
          hint="Define a qué puede entrar. Se puede cambiar después desde su ficha."
        >
          <Controller
            control={control}
            name="role"
            render={({ field, fieldState }) => (
              <>
                <div className="grid gap-2 sm:grid-cols-2">
                  {ASSIGNABLE_ROLES.map((option, i) => (
                    <Option
                      key={option.value}
                      ref={i === 0 ? field.ref : undefined}
                      name="rol"
                      selected={field.value === option.value}
                      onSelect={() => field.onChange(option.value)}
                      title={option.label}
                      detail={option.hint}
                    />
                  ))}
                </div>
                <FieldError errors={[fieldState.error]} />
              </>
            )}
          />
        </CardSection>

        <ServerError form={form} />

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
