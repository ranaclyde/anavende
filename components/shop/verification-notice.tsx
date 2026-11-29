"use client";

import Link from "next/link";
import { useId, useRef, useState, useTransition } from "react";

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
import { resendVerification } from "@/modules/users/actions";

/**
 * «Revisá tu email» (RF-05). Hasta abrir el enlace no se puede entrar: por eso
 * el reenvío vive acá.
 */
export function VerificationNotice({
  email,
  returnTo,
}: {
  email?: string;
  /** El mismo destino que viajó en el primer email. */
  returnTo?: string;
}) {
  const [resending, startTransition] = useTransition();
  const [resent, setResent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // El reenvío también pide el token de Turnstile.
  const [captcha, setCaptcha] = useState<string | null>(null);
  const turnstile = useRef<TurnstileHandle>(null);
  const noticeId = useId();
  const captchaMissing = TURNSTILE_ENABLED && !captcha;

  const resend = () => {
    if (!email) return;
    setError(null);
    startTransition(async () => {
      const r = await resendVerification({
        email,
        returnTo,
        captcha: captcha ?? undefined,
      });
      turnstile.current?.reset();
      if (r.ok) setResent(true);
      else setError(r.message);
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Revisá tu email</CardTitle>
        <CardDescription>
          Te mandamos un enlace para confirmar la cuenta
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-body-sm text-ink-secondary">
          {email ? (
            <>
              Lo mandamos a <span className="text-ink">{email}</span>. Abrí el
              enlace y ya podés entrar.
            </>
          ) : (
            "Abrí el enlace que te mandamos y ya podés entrar."
          )}{" "}
          Si no lo ves en unos minutos, fijate en el correo no deseado.
        </p>

        {email && (
          <div className="flex flex-col items-start gap-2">
            {resent ? (
              <p className="text-body-sm text-success">
                Listo, te mandamos otro.
              </p>
            ) : (
              <>
                <div className="self-stretch">
                  <Turnstile
                    action="reenvio"
                    ref={turnstile}
                    onToken={setCaptcha}
                    noticeId={noticeId}
                  />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  loading={resending}
                  loadingLabel="Reenviando"
                  disabled={captchaMissing}
                  aria-describedby={captchaMissing ? noticeId : undefined}
                  onClick={resend}
                >
                  No me llegó, reenviar
                </Button>
              </>
            )}
            <FieldError>{error}</FieldError>
          </div>
        )}

        <Button asChild variant="tertiary" size="lg" className="self-start">
          <Link
            href={
              returnTo
                ? `/ingresar?volver=${encodeURIComponent(returnTo)}`
                : "/ingresar"
            }
          >
            Ir a ingresar
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
