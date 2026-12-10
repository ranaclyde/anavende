"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useId, useRef, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";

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
import { TextField } from "@/components/ui/form-fields";
import { ServerError, useClearServerError } from "@/components/ui/server-error";
import { WhatsAppIcon } from "@/components/ui/whatsapp-icon";
import { applyServerErrors } from "@/lib/form";
import { internalRedirectTarget } from "@/lib/redirect-target";
import { whatsappLink } from "@/lib/whatsapp";
import { resendVerification, signInUser } from "@/modules/users/actions";
import type { SocialProvider } from "@/modules/users/providers";
import { signInSchema } from "@/modules/users/schemas";

/** Lo que el servidor dice de la cuenta, no del formulario: va en su recuadro. */
type AccountState = {
  code: "USER_BANNED" | "ACCOUNT_CLOSED" | "EMAIL_NOT_VERIFIED";
  details: Record<string, unknown> | null;
};

const ACCOUNT_CODES = new Set<string>([
  "USER_BANNED",
  "ACCOUNT_CLOSED",
  "EMAIL_NOT_VERIFIED",
]);

/**
 * Ingreso (RF-06). Bloqueado y dado de baja llegan de GoTrue como el mismo
 * `user_banned`; la acción los distingue mirando el perfil, porque a quien se
 * fue por su cuenta no se le dice que está bloqueado (RN-13).
 */
export function LoginForm({
  returnTo,
  whatsapp,
  providers,
}: {
  returnTo?: string;
  /** Para los avisos de cuenta bloqueada y dada de baja. */
  whatsapp?: string | null;
  providers: readonly SocialProvider[];
}) {
  const router = useRouter();
  const [submitting, startTransition] = useTransition();
  const [resending, startResend] = useTransition();
  const [account, setAccount] = useState<AccountState | null>(null);
  const [resent, setResent] = useState(false);
  const form = useForm<
    z.input<typeof signInSchema>,
    unknown,
    z.output<typeof signInSchema>
  >({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });
  useClearServerError(form);
  const { control } = form;

  // Un token por envío, para ingresar o para reenviar la verificación.
  const [captcha, setCaptcha] = useState<string | null>(null);
  const turnstile = useRef<TurnstileHandle>(null);
  const noticeId = useId();
  const captchaMissing = TURNSTILE_ENABLED && !captcha;

  const banned = account?.code === "USER_BANNED";
  const closed = account?.code === "ACCOUNT_CLOSED";
  const unverified = account?.code === "EMAIL_NOT_VERIFIED";
  const reason = account?.details?.reason as string | null | undefined;
  const unverifiedEmail = account?.details?.email as string | undefined;

  const signIn = () => {
    setAccount(null);
    setResent(false);

    startTransition(async () => {
      const r = await signInUser({
        ...form.getValues(),
        captcha: captcha ?? undefined,
      });
      turnstile.current?.reset();

      if (!r.ok) {
        if (ACCOUNT_CODES.has(r.code)) {
          setAccount({
            code: r.code as AccountState["code"],
            details: r.details ?? null,
          });
        } else {
          applyServerErrors(form.setError, r);
        }
        return;
      }

      // `//otro.com` también empieza con `/`.
      router.push(internalRedirectTarget(returnTo) ?? "/");
      router.refresh();
    });
  };

  const resend = () => {
    if (!unverifiedEmail) return;
    startResend(async () => {
      const r = await resendVerification({
        email: unverifiedEmail,
        returnTo,
        captcha: captcha ?? undefined,
      });
      turnstile.current?.reset();
      if (r.ok) setResent(true);
      else form.setError("root.server", { type: "server", message: r.message });
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Ingresá a tu cuenta</CardTitle>
        <CardDescription>
          Para ver tus compras, tu carrito y tus favoritos
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <SocialProviderButtons
          returnTo={returnTo}
          mode="ingreso"
          available={providers}
        />

        <form
          onSubmit={(e) => form.handleSubmit(signIn)(e)}
          className="flex flex-col gap-5"
          noValidate
        >
          <TextField
            control={control}
            name="email"
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
          />

          <div className="relative">
            {/*
              Antes del campo en el DOM, como estaba: el Tab pasa por acá
              antes de la contraseña. Al lado de la etiqueta y no adentro: un
              enlace no se nombra con ella.
            */}
            <Link
              href="/recuperar"
              className="absolute top-0 right-0 rounded-pill text-caption text-ink-secondary underline underline-offset-4 hover:text-ink"
            >
              ¿La olvidaste?
            </Link>
            <TextField
              control={control}
              name="password"
              id="password"
              label="Contraseña"
              type="password"
              autoComplete="current-password"
            />
          </div>

          {/* RF-27: hay que decir por qué. */}
          {banned && (
            <div
              role="alert"
              className="flex flex-col gap-2 rounded-image border border-danger bg-danger-tint p-4"
            >
              <p className="text-body-sm font-medium text-danger">
                Tu cuenta está bloqueada
              </p>
              {reason && (
                <p className="text-body-sm text-ink">
                  Motivo registrado: {reason}
                </p>
              )}
              {/* Sin número configurado, la frase sola y no un enlace roto. */}
              {whatsapp ? (
                <a
                  href={whatsappLink(
                    whatsapp,
                    "Hola, mi cuenta figura bloqueada y quería consultar.",
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-fit items-center gap-1.5 rounded-pill text-caption text-ink-secondary underline underline-offset-4 hover:text-ink"
                >
                  <WhatsAppIcon className="size-3.5" />
                  Si creés que es un error, escribinos y lo vemos.
                </a>
              ) : (
                <p className="text-caption text-ink-secondary">
                  Si creés que es un error, escribinos por WhatsApp y lo vemos.
                </p>
              )}
            </div>
          )}

          {/* Se fue por su cuenta (RN-13): sin motivo, y con la vuelta. */}
          {closed && (
            <div
              role="alert"
              className="flex flex-col gap-2 rounded-image border border-border bg-surface-sunken p-4"
            >
              <p className="text-body-sm font-medium text-ink">
                Tu cuenta está dada de baja
              </p>
              <p className="text-body-sm text-ink-secondary">
                La diste de baja vos. No borramos nada: si querés volver,
                escribinos y la reactivamos con tus compras, tus direcciones y
                tus favoritos donde los dejaste.
              </p>
              {whatsapp ? (
                <a
                  href={whatsappLink(
                    whatsapp,
                    "Hola, había dado de baja mi cuenta y quería volver.",
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-fit items-center gap-1.5 rounded-pill text-caption text-ink-secondary underline underline-offset-4 hover:text-ink"
                >
                  <WhatsAppIcon className="size-3.5" />
                  Escribinos y la reactivamos.
                </a>
              ) : (
                <p className="text-caption text-ink-secondary">
                  Escribinos por WhatsApp y la reactivamos.
                </p>
              )}
            </div>
          )}

          {/* Se explica y se resuelve en el mismo lugar. */}
          {unverified && (
            <div
              role="alert"
              className="flex flex-col items-start gap-3 rounded-image border border-warning bg-warning-tint p-4"
            >
              <p className="text-body-sm text-ink">
                {resent
                  ? "Te mandamos otro email. Abrilo y volvé a entrar."
                  : "Todavía no confirmaste tu email. Abrí el enlace que te mandamos y después entrá."}
              </p>
              {!resent && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={resending}
                  loadingLabel="Reenviando"
                  disabled={captchaMissing}
                  aria-describedby={captchaMissing ? noticeId : undefined}
                  onClick={resend}
                >
                  Reenviar verificación
                </Button>
              )}
            </div>
          )}

          {!banned && !closed && !unverified && <ServerError form={form} />}

          <Turnstile
            action="ingreso"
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
            loadingLabel="Ingresando"
            disabled={captchaMissing}
            aria-describedby={captchaMissing ? noticeId : undefined}
          >
            Ingresar
          </Button>

          <p className="text-center text-body-sm text-ink-secondary">
            ¿Todavía no tenés cuenta?{" "}
            <Link
              href={
                returnTo
                  ? `/registro?volver=${encodeURIComponent(returnTo)}`
                  : "/registro"
              }
              className="rounded-pill text-ink underline underline-offset-4"
            >
              Creá una
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
