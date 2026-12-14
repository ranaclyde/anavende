"use client";

import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useId, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";

import { Turnstile, type TurnstileHandle } from "@/components/shop/turnstile";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { TextField } from "@/components/ui/form-fields";
import { ServerError, useClearServerError } from "@/components/ui/server-error";
import { applyServerErrors } from "@/lib/form";
import { requestPasswordReset } from "@/modules/users/actions";
import { passwordResetSchema } from "@/modules/users/schemas";

/**
 * Pedido de recuperación de contraseña (RF-05). La respuesta es la misma haya
 * o no una cuenta con ese email.
 */
export function ForgotPasswordForm() {
  const [sent, setSent] = useState<string | null>(null);
  const form = useForm<
    z.input<typeof passwordResetSchema>,
    unknown,
    z.output<typeof passwordResetSchema>
  >({
    resolver: zodResolver(passwordResetSchema),
    defaultValues: { email: "" },
  });
  useClearServerError(form);
  const submitting = form.formState.isSubmitting;

  // El token de Turnstile, uno por envío.
  const turnstile = useRef<TurnstileHandle>(null);
  const noticeId = useId();

  const requestLink = async () => {
    const captcha = await turnstile.current?.token();
    if (captcha === null) return;
    const { email } = form.getValues();
    const r = await requestPasswordReset({ email, captcha });
    turnstile.current?.reset();

    if (!r.ok) {
      applyServerErrors(form.setError, r);
      return;
    }

    setSent(email);
  };

  if (sent !== null) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Revisá tu email</CardTitle>
          <CardDescription>
            Te mandamos el enlace para cambiarla
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-body-sm text-ink-secondary">
            Si hay una cuenta con <span className="text-ink">{sent}</span>, ahí
            va a estar el enlace. Si no lo ves, fijate en el correo no deseado.
          </p>
          <Button asChild variant="tertiary" size="lg">
            <Link href="/ingresar">Volver a ingresar</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Recuperá tu contraseña</CardTitle>
        <CardDescription>
          Escribí tu email y te mandamos un enlace para cambiarla
        </CardDescription>
      </CardHeader>
      <CardContent>
        {/* Enviado antes de que cargue el JavaScript, los datos no van a la URL. */}
        <form
          method="post"
          onSubmit={(e) => form.handleSubmit(requestLink)(e)}
          className="flex flex-col gap-5"
          noValidate
        >
          <TextField
            control={form.control}
            name="email"
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
          />

          <ServerError form={form} />

          <Turnstile
            action="recuperacion"
            ref={turnstile}
            noticeId={noticeId}
          />

          <Button
            type="submit"
            variant="brand"
            size="lg"
            className="w-full"
            loading={submitting}
            loadingLabel="Mandando el email"
            aria-describedby={noticeId}
          >
            Mandame el enlace
          </Button>

          <p className="text-center text-body-sm text-ink-secondary">
            ¿Te acordaste?{" "}
            <Link
              href="/ingresar"
              className="rounded-pill text-ink underline underline-offset-4"
            >
              Ingresá
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
