"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";

import { SocialProviderButtons } from "@/components/shop/social-providers";
import {
  Turnstile,
  TURNSTILE_ENABLED,
  type TurnstileHandle,
} from "@/components/shop/turnstile";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { FieldHint, Label } from "@/components/ui/label";
import { readErrors, NO_ERRORS, type FormErrors } from "@/lib/form";
import { signUpUser } from "@/modules/users/actions";
import type { SocialProvider } from "@/modules/users/providers";

type Field = "firstName" | "lastName" | "email" | "phone" | "password";

/**
 * Alta de cuenta (RF-05). Va a una Server Action y no al `signUp` del
 * cliente: el alta tiene que poder compensarse si falla a mitad (TS §13.4).
 */
export function SignUpForm({
  returnTo,
  providers,
}: {
  returnTo?: string;
  providers: readonly SocialProvider[];
}) {
  const router = useRouter();
  const [submitting, startTransition] = useTransition();
  const [errors, setErrors] = useState<FormErrors<Field>>(NO_ERRORS);

  // El token de Turnstile, uno por envío.
  const [captcha, setCaptcha] = useState<string | null>(null);
  const turnstile = useRef<TurnstileHandle>(null);
  const noticeId = useId();
  const captchaMissing = TURNSTILE_ENABLED && !captcha;

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setErrors(NO_ERRORS);

    startTransition(async () => {
      const r = await signUpUser({
        firstName: String(data.get("firstName") ?? ""),
        lastName: String(data.get("lastName") ?? ""),
        email: String(data.get("email") ?? ""),
        phone: String(data.get("phone") ?? ""),
        password: String(data.get("password") ?? ""),
        // Para que el enlace del email devuelva a la ficha y no a «Mi cuenta».
        returnTo,
        captcha: captcha ?? undefined,
      });
      turnstile.current?.reset();

      if (!r.ok) {
        setErrors(readErrors<Field>(r));
        return;
      }

      const query = new URLSearchParams({ email: r.data.email });
      if (returnTo) query.set("volver", returnTo);
      router.push(`/registro/verificar?${query}`);
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Creá tu cuenta</CardTitle>
        <CardDescription>
          Te sirve para guardar el carrito y seguir tus compras
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <SocialProviderButtons
          returnTo={returnTo}
          mode="registro"
          available={providers}
        />

        <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
          {/* Dos campos: hace falta el nombre de pila para saludar en los emails. */}
          <div className="flex flex-col gap-5 sm:flex-row sm:gap-4">
            <div className="flex flex-1 flex-col gap-2">
              <Label htmlFor="firstName">Nombre</Label>
              <Input
                id="firstName"
                name="firstName"
                autoComplete="given-name"
                required
                aria-invalid={!!errors.fields.firstName || undefined}
                aria-describedby={
                  errors.fields.firstName ? "e-firstName" : undefined
                }
              />
              <FieldError id="e-firstName">
                {errors.fields.firstName}
              </FieldError>
            </div>

            <div className="flex flex-1 flex-col gap-2">
              <Label htmlFor="lastName">Apellido</Label>
              <Input
                id="lastName"
                name="lastName"
                autoComplete="family-name"
                required
                aria-invalid={!!errors.fields.lastName || undefined}
                aria-describedby={
                  errors.fields.lastName ? "e-lastName" : undefined
                }
              />
              <FieldError id="e-lastName">{errors.fields.lastName}</FieldError>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              aria-invalid={!!errors.fields.email || undefined}
              aria-describedby={errors.fields.email ? "e-email" : undefined}
            />
            <FieldError id="e-email">{errors.fields.email}</FieldError>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="phone">Teléfono</Label>
            <Input
              id="phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="11 5555 5555"
              required
              aria-invalid={!!errors.fields.phone || undefined}
              aria-describedby={errors.fields.phone ? "e-phone" : "ayuda-phone"}
            />
            {errors.fields.phone ? (
              <FieldError id="e-phone">{errors.fields.phone}</FieldError>
            ) : (
              <FieldHint id="ayuda-phone">
                Por acá coordinamos la entrega y el pago.
              </FieldHint>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="password">Contraseña</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              aria-invalid={!!errors.fields.password || undefined}
              aria-describedby={
                errors.fields.password ? "e-password" : "ayuda-password"
              }
            />
            {errors.fields.password ? (
              <FieldError id="e-password">{errors.fields.password}</FieldError>
            ) : (
              <FieldHint id="ayuda-password">Al menos 8 caracteres.</FieldHint>
            )}
          </div>

          <FieldError>{errors.general}</FieldError>

          <Turnstile
            action="alta"
            ref={turnstile}
            onToken={setCaptcha}
            noticeId={noticeId}
          />

          <Button
            type="submit"
            variant="brand"
            size="lg"
            className="w-full"
            loading={submitting}
            loadingLabel="Creando la cuenta"
            disabled={captchaMissing}
            aria-describedby={captchaMissing ? noticeId : undefined}
          >
            Crear cuenta
          </Button>

          <p className="text-center text-body-sm text-ink-secondary">
            ¿Ya tenés cuenta?{" "}
            <Link
              href={
                returnTo
                  ? `/ingresar?volver=${encodeURIComponent(returnTo)}`
                  : "/ingresar"
              }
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
