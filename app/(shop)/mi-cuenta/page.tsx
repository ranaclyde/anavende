import { BadgeCheck, CircleAlert, UserX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { WithdrawClosureButton } from "@/components/shop/closure/withdraw";
import { ChangePasswordForm } from "@/components/shop/change-password-form";
import { AnimatedFace } from "@/components/shop/animated-face";
import { ProfileAvatar } from "@/components/shop/profile-avatar";
import { MyProfileForm } from "@/components/shop/my-profile-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { localPhone } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Mi cuenta" };

/**
 * Dos columnas recién desde `xl`: con el menú al costado, a 1024px Nombre y
 * Apellido no entran cómodos uno al lado del otro.
 */
export default async function MyAccountPage({
  searchParams,
}: {
  searchParams: Promise<{ contrasena?: string }>;
}) {
  const session = await getSession();
  // Quien viene de definir la contraseña desde el enlace de recuperación no
  // tiene otra señal de que salió bien: se dice en la tarjeta de la contraseña.
  const { contrasena: passwordStatus } = await searchParams;

  if (!session) {
    redirect("/ingresar?volver=/mi-cuenta");
  }

  const { profile, identity } = session;

  return (
    <div className="grid items-start gap-6 xl:grid-cols-2">
      {/* El destino del aviso de la cuenta sin teléfono. */}
      <Card id="mis-datos" className="scroll-mt-24">
        <CardHeader>
          <CardTitle>Mis datos</CardTitle>
          <CardDescription>
            Con estos datos coordinamos tus compras
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {/* Arriba de todo, que es donde se busca. */}
          <ProfileAvatar
            face={<AnimatedFace account={profile} size={96} eager />}
            currentAvatarKey={profile.avatarKey}
          />
          <AccountEmail
            email={profile.email}
            verified={identity.emailVerified}
          />
          <MyProfileForm
            firstName={profile.firstName}
            lastName={profile.lastName}
            // Se guarda como +549…; se muestra como lo escribe la gente.
            phone={localPhone(profile.phone)}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Contraseña</CardTitle>
          <CardDescription>
            {identity.hasPassword
              ? "Para cambiarla te pedimos la actual"
              : "Entraste con Google. Si definís una, también vas a poder entrar con tu email"}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {passwordStatus === "nueva" ? (
            <p role="status" className="text-body-sm text-success">
              Listo, ya tenés tu contraseña nueva.
            </p>
          ) : null}
          <ChangePasswordForm
            email={profile.email}
            firstName={profile.firstName}
            lastName={profile.lastName}
            hasPassword={identity.hasPassword}
          />
        </CardContent>
      </Card>

      {/* Una administradora no se da de baja (RF-34 es de compradores). */}
      {session.role === "customer" ? (
        <AccountClosureSection
          requestedOn={profile.closureRequestedAt}
          reason={profile.closureReason}
        />
      ) : null}
    </div>
  );
}

const DATE_FORMAT = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "America/Argentina/Buenos_Aires",
});

/**
 * A la vista y no escondida: RF-34 pide un acceso visible. El `id` es porque
 * el pie de la tienda enlaza acá; `scroll-mt`, para que no la tape el
 * encabezado fijo.
 */
function AccountClosureSection({
  requestedOn,
  reason,
}: {
  requestedOn: Date | null;
  reason: string | null;
}) {
  return (
    <section
      id="baja"
      aria-label="Baja de la cuenta"
      className="scroll-mt-24 xl:col-span-2"
    >
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            Baja de la cuenta
            {requestedOn ? <Badge tone="warning">Pedida</Badge> : null}
          </CardTitle>
          <CardDescription>
            {requestedOn
              ? `La pediste el ${DATE_FORMAT.format(requestedOn)}. Hasta que la procesemos podés mirar la tienda, pero no comprar ni hacer cambios.`
              : "Si ya no querés usar tu cuenta, podés pedir que la demos de baja. Tus compras no se borran."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {requestedOn ? (
            <>
              {reason ? (
                <p className="text-body-sm text-ink-secondary">
                  Tu motivo: «{reason}»
                </p>
              ) : null}
              <WithdrawClosureButton />
            </>
          ) : (
            <Button
              asChild
              variant="destructive"
              size="md"
              className="self-start"
            >
              <Link href="/mi-cuenta/baja">
                <UserX aria-hidden />
                Pedir la baja de mi cuenta
              </Link>
            </Button>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

/**
 * Un `input` de solo lectura y no texto suelto: el lector de pantalla lo
 * anuncia y se puede copiar. «No editable» lo dice el fondo; la letra no se
 * agrisa. Sin verificar casi no se ve (no se puede entrar así), pero un estado
 * raro de la cuenta no tiene que dibujarse como bueno.
 */
function AccountEmail({
  email,
  verified,
}: {
  email: string;
  verified: boolean;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="email">Email</Label>
      <div className="relative">
        <Input
          id="email"
          type="email"
          value={email}
          readOnly
          aria-describedby="email-estado"
          className={cn(
            "cursor-default truncate bg-canvas",
            verified ? "pr-12" : "pr-36",
          )}
        />
        {verified ? (
          <span
            id="email-estado"
            title="Email verificado"
            className="absolute inset-y-0 right-4 flex items-center text-success"
          >
            <BadgeCheck aria-hidden className="size-5" />
            <span className="sr-only">Verificado</span>
          </span>
        ) : (
          <span
            id="email-estado"
            className="absolute inset-y-0 right-4 flex items-center gap-1 text-body-sm text-warning"
          >
            <CircleAlert aria-hidden className="size-4" />
            Sin verificar
          </span>
        )}
      </div>
    </div>
  );
}
