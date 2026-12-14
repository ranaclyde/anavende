"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";
import {
  type Control,
  useForm,
  useFormState,
  useWatch,
  type UseFormTrigger,
} from "react-hook-form";
import type { z } from "zod";

import { PasswordField } from "@/components/shop/password-field";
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
import { applyServerErrors } from "@/lib/form";
import { withStrongPassword } from "@/lib/password-strength";
import { signUpUser } from "@/modules/users/actions";
import type { SocialProvider } from "@/modules/users/providers";
import { signUpSchema } from "@/modules/users/schemas";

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
  const form = useForm<
    z.input<typeof signUpSchema>,
    unknown,
    z.output<typeof signUpSchema>
  >({
    resolver: withStrongPassword(zodResolver(signUpSchema), "password", (v) => [
      v.firstName,
      v.lastName,
      v.email,
    ]),
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
      password: "",
    },
  });
  useClearServerError(form);
  const { control } = form;

  // El token de Turnstile, uno por envío.
  const [captcha, setCaptcha] = useState<string | null>(null);
  const turnstile = useRef<TurnstileHandle>(null);
  const noticeId = useId();
  const captchaMissing = TURNSTILE_ENABLED && !captcha;

  const signUp = () => {
    startTransition(async () => {
      const r = await signUpUser({
        ...form.getValues(),
        // Para que el enlace del email devuelva a la ficha y no a «Mi cuenta».
        returnTo,
        captcha: captcha ?? undefined,
      });
      turnstile.current?.reset();

      if (!r.ok) {
        applyServerErrors(form.setError, r);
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

        <form
          onSubmit={(e) => form.handleSubmit(signUp)(e)}
          className="flex flex-col gap-5"
          noValidate
        >
          {/* Dos campos: hace falta el nombre de pila para saludar en los emails. */}
          <div className="flex flex-col gap-5 sm:flex-row sm:gap-4">
            <TextField
              control={control}
              name="firstName"
              id="firstName"
              label="Nombre"
              autoComplete="given-name"
              fieldClassName="flex-1"
            />
            <TextField
              control={control}
              name="lastName"
              id="lastName"
              label="Apellido"
              autoComplete="family-name"
              fieldClassName="flex-1"
            />
          </div>

          <TextField
            control={control}
            name="email"
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
          />

          <TextField
            control={control}
            name="phone"
            id="phone"
            label="Teléfono"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="11 5555 5555"
            hint="Por acá coordinamos la entrega y el pago."
          />

          <SignUpPasswordField control={control} trigger={form.trigger} />

          <ServerError form={form} />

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
            // También mientras se mide la contraseña, antes de ir al servidor.
            loading={submitting || form.formState.isSubmitting}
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

type SignUpValues = z.input<typeof signUpSchema>;

/**
 * La contraseña se mide contra el nombre y el email: se leen acá y no en el
 * formulario, para que cada tecla en esos campos no lo vuelva a dibujar
 * entero. Si la contraseña quedó rechazada por débil y cambian, se vuelve a
 * medir: el aviso no puede quedar por un nombre que ya no está.
 */
function SignUpPasswordField({
  control,
  trigger,
}: {
  control: Control<SignUpValues, unknown, z.output<typeof signUpSchema>>;
  trigger: UseFormTrigger<SignUpValues>;
}) {
  const personal = useWatch({
    control,
    name: ["firstName", "lastName", "email"],
  });
  const { errors } = useFormState({ control, name: "password" });
  const weak = errors.password?.type === "weak";
  const personalKey = personal.join("\n");

  // Solo cuando cambian el nombre o el email, no cuando cambia `weak`.
  const recheck = useEffectEvent(() => {
    if (weak) void trigger("password");
  });
  useEffect(() => recheck(), [personalKey]);

  return (
    <PasswordField
      control={control}
      name="password"
      id="password"
      label="Contraseña"
      userInputs={personal}
    />
  );
}
