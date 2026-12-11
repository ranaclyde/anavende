"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { useForm, useWatch } from "react-hook-form";
import type { z } from "zod";

import {
  AddressForm,
  type AddressValues,
} from "@/components/shop/addresses/form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldDescription, FieldError } from "@/components/ui/field";
import { TextField } from "@/components/ui/form-fields";
import { Label } from "@/components/ui/label";
import { ServerError, useClearServerError } from "@/components/ui/server-error";
import { applyServerErrors } from "@/lib/form";
import { cn } from "@/lib/utils";
import { confirmOrder } from "@/modules/orders/actions";
import { checkoutFormInput } from "@/modules/orders/schemas";
import { resendVerification } from "@/modules/users/actions";

/** Los que tienen un lugar en la pantalla; el resto del error va arriba. */
const SHOWN_FIELDS = new Set(["name", "phone", "addressId"]);

type CheckoutAddress = {
  id: string;
  name: string;
  /** «Mitre 123, 3° B · Viedma · Recibe Ana Pérez», armado en el servidor. */
  detail: string;
};

/**
 * «Lo que viste ya no es lo que hay» (TECHNICAL-SPEC §8.4 paso 3): se refresca
 * la página, y confirmar otra vez ya manda los precios nuevos.
 */
const CART_CHANGED_CODES = new Set([
  "PRICE_CHANGED",
  "PRODUCT_UNAVAILABLE",
  "INSUFFICIENT_STOCK",
]);

/**
 * Nombre y teléfono van a la orden y no cambian la cuenta, salvo el teléfono
 * de la cuenta que no tiene, si se marca la casilla (§13.4).
 *
 * No es un `<form>`: el de la dirección nueva vive adentro, y un formulario
 * no puede contener a otro. Confirmar lee el estado.
 */
export function Checkout({
  idempotencyKey,
  email,
  emailVerified,
  initialName,
  initialPhone,
  offerSavePhone,
  addresses,
  maxReached,
  newAddress,
  expected,
  paymentMethods,
  summary,
}: {
  idempotencyKey: string;
  email: string;
  emailVerified: boolean;
  initialName: string;
  initialPhone: string;
  /** La cuenta no tiene teléfono: se ofrece guardarlo, marcado. */
  offerSavePhone: boolean;
  addresses: CheckoutAddress[];
  maxReached: boolean;
  newAddress: AddressValues;
  expected: { variantId: string; unitPrice: string; quantity: number }[];
  paymentMethods: { id: string; name: string }[];
  summary: ReactNode;
}) {
  const router = useRouter();
  const [confirming, startTransition] = useTransition();
  const [addingAddress, setAddingAddress] = useState(addresses.length === 0);
  const [added, setAdded] = useState<string | null>(null);
  const form = useForm<
    z.input<typeof checkoutFormInput>,
    unknown,
    z.output<typeof checkoutFormInput>
  >({
    resolver: zodResolver(checkoutFormInput),
    defaultValues: {
      name: initialName,
      phone: initialPhone,
      savePhone: true,
      delivery: "envio",
      addressId: undefined,
    },
  });
  useClearServerError(form);
  const { control, setValue } = form;
  const [name, phone, savePhone, delivery, addressId] = useWatch({
    control,
    name: ["name", "phone", "savePhone", "delivery", "addressId"],
  });
  const errors = form.formState.errors;
  // Lo que no se escribe: después del primer envío, también se revalida.
  const choice = () => ({
    shouldDirty: true,
    shouldValidate: form.formState.isSubmitted,
  });

  // Derivada y no sincronizada con un efecto: si la elegida ya no está (se
  // borró desde otra pestaña), vale la predeterminada. La recién cargada vale
  // aunque la lista todavía no la traiga: el refresco que la suma puede
  // llegar después de confirmar.
  const selectedId =
    addresses.find((d) => d.id === addressId)?.id ??
    (addressId !== undefined && addressId === added ? addressId : null) ??
    addresses[0]?.id ??
    null;

  const reason = !emailVerified
    ? "Confirmá tu email para poder hacer el pedido."
    : name.trim() === ""
      ? "Falta tu nombre."
      : phone.trim() === ""
        ? "Falta tu teléfono: lo necesitamos para coordinar la entrega."
        : delivery === "envio" && !selectedId
          ? "Elegí a dónde te lo enviamos, o cargá una dirección."
          : null;

  function confirm() {
    // Lo escrito, no la salida del esquema: el servidor lo vuelve a validar.
    const v = form.getValues();
    startTransition(async () => {
      const r = await confirmOrder({
        idempotencyKey,
        name: v.name,
        phone: v.phone,
        savePhone: offerSavePhone && v.savePhone === true,
        delivery: v.delivery,
        addressId: v.delivery === "envio" ? v.addressId : undefined,
        expected,
      });

      if (r.ok) {
        // `replace`: volver atrás no tiene que traer un checkout ya usado. El
        // refresco pone al día la píldora del carrito, que la navegación no toca.
        router.replace(`/orden/${r.data.orderNumber}`);
        router.refresh();
        return;
      }

      applyServerErrors(form.setError, r, (path) => SHOWN_FIELDS.has(path));
      // NOT_FOUND es la dirección elegida, borrada desde otra pestaña: el
      // refresco la saca de la lista y deja elegida la predeterminada.
      if (CART_CHANGED_CODES.has(r.code) || r.code === "NOT_FOUND") {
        router.refresh();
      }
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-8">
      <div className="flex flex-col gap-6">
        <Section id="datos-titulo" title="Tus datos">
          {emailVerified ? null : <UnverifiedEmail email={email} />}

          <p className="text-body-sm text-ink-secondary">
            Email: <span className="text-ink">{email}</span>
          </p>

          <div className="flex flex-col gap-5 sm:flex-row sm:gap-4">
            <TextField
              control={control}
              name="name"
              id="checkout-nombre"
              label="Nombre"
              autoComplete="name"
              fieldClassName="flex-1"
            />
            <div className="flex flex-1 flex-col gap-2">
              <TextField
                control={control}
                name="phone"
                id="checkout-telefono"
                label="Teléfono"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                hint="Por acá coordinamos la entrega y el pago."
              />
              {offerSavePhone ? (
                <div className="flex items-center gap-2 pt-1">
                  <Checkbox
                    id="checkout-guardar-telefono"
                    checked={savePhone}
                    onCheckedChange={(v) =>
                      setValue("savePhone", v === true, choice())
                    }
                  />
                  <Label
                    htmlFor="checkout-guardar-telefono"
                    className="text-body-sm font-normal"
                  >
                    Guardar este teléfono en mi cuenta
                  </Label>
                </div>
              ) : null}
            </div>
          </div>

          <p className="text-caption text-ink-secondary">
            {offerSavePhone
              ? "Lo que cambies acá vale para este pedido, salvo el teléfono si lo guardás. "
              : "Lo que cambies acá vale para este pedido. "}
            Los datos de tu cuenta se cambian en{" "}
            <Link
              href="/mi-cuenta"
              className="rounded-pill underline underline-offset-4"
            >
              Mis datos
            </Link>
            .
          </p>
        </Section>

        <Section id="entrega-titulo" title="Entrega">
          {/*
            La guía señala las opciones y no la sección: con el envío, la
            sección mide más que la pantalla del teléfono.
          */}
          <fieldset className="flex flex-col gap-3" data-ayuda="entrega">
            <legend className="sr-only">¿Cómo querés recibirlo?</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <RadioCard
                name="entrega"
                selectedId={delivery === "envio"}
                onSelect={() => setValue("delivery", "envio", choice())}
                title="Que me lo envíen"
                detail="A domicilio, en Viedma, Carmen de Patagones y alrededores."
              />
              <RadioCard
                name="entrega"
                selectedId={delivery === "retiro"}
                onSelect={() => setValue("delivery", "retiro", choice())}
                title="Lo retiro"
                detail="Te pasamos por WhatsApp dónde y cuándo retirarlo."
              />
            </div>
          </fieldset>

          {delivery === "envio" ? (
            <div className="flex flex-col gap-3 border-t border-border pt-4">
              <p
                id="direccion-titulo"
                className="text-body font-medium text-ink"
              >
                ¿A dónde te lo enviamos?
              </p>

              {addresses.length > 0 ? (
                <fieldset
                  aria-labelledby="direccion-titulo"
                  className="flex flex-col gap-3"
                >
                  {addresses.map((d) => (
                    <RadioCard
                      key={d.id}
                      name="direccion"
                      selectedId={d.id === selectedId}
                      onSelect={() => setValue("addressId", d.id, choice())}
                      title={d.name}
                      detail={d.detail}
                    />
                  ))}
                </fieldset>
              ) : null}

              <FieldError errors={[errors.addressId]} />

              {addingAddress ? (
                <div className="flex flex-col gap-4 rounded-image bg-surface-sunken p-4 sm:p-5">
                  <p className="text-body font-medium text-ink">
                    Nueva dirección
                  </p>
                  <AddressForm
                    initialValues={newAddress}
                    onSave={(id) => {
                      setAdded(id);
                      setValue("addressId", id, choice());
                      setAddingAddress(false);
                      router.refresh();
                    }}
                    onCancel={
                      addresses.length > 0
                        ? () => setAddingAddress(false)
                        : undefined
                    }
                  />
                </div>
              ) : maxReached ? (
                <FieldDescription>
                  Ya tenés 3 direcciones guardadas, que es el máximo. Las
                  cambiás desde{" "}
                  <Link
                    href="/mi-cuenta/direcciones"
                    className="rounded-pill underline underline-offset-4"
                  >
                    tus direcciones
                  </Link>
                  .
                </FieldDescription>
              ) : (
                <Button
                  type="button"
                  variant="tertiary"
                  size="md"
                  className="self-start"
                  onClick={() => setAddingAddress(true)}
                >
                  <Plus aria-hidden />
                  Agregar una dirección
                </Button>
              )}
            </div>
          ) : null}

          <p className="text-caption text-ink-secondary">
            Entregamos en Viedma, Carmen de Patagones y alrededores. El costo
            del envío se coordina y abona junto con el pago por WhatsApp.
          </p>
        </Section>

        {paymentMethods.length > 0 ? (
          <Section id="pagos-titulo" title="Medios de pago" guide="pagos">
            <ul className="flex flex-wrap gap-2">
              {paymentMethods.map((m) => (
                <li
                  key={m.id}
                  className="rounded-pill bg-surface-sunken px-3 py-1 text-body-sm text-ink"
                >
                  {m.name}
                </li>
              ))}
            </ul>
            <p className="text-caption text-ink-secondary">
              Son los que aceptamos. No se cobra nada acá: el pago lo
              coordinamos por WhatsApp cuando confirmás.
            </p>
          </Section>
        ) : null}
      </div>

      <section
        aria-labelledby="resumen-titulo"
        className="flex flex-col gap-4 rounded-card bg-surface p-5 shadow-md lg:sticky lg:top-18"
      >
        <h2 id="resumen-titulo" className="text-body-lg font-medium text-ink">
          Resumen
        </h2>

        {summary}

        <div className="flex flex-col gap-2">
          <Button
            size="lg"
            variant="brand"
            className="w-full"
            data-ayuda="confirmar-pedido"
            disabled={reason !== null}
            aria-describedby={reason ? "confirmar-motivo" : undefined}
            loading={confirming}
            loadingLabel="Confirmando el pedido"
            onClick={() => {
              // La elegida se deriva: la que se envía es la que se ve marcada.
              setValue("addressId", selectedId ?? undefined);
              void form.handleSubmit(confirm)();
            }}
          >
            Confirmar pedido
          </Button>
          {reason ? (
            <p
              id="confirmar-motivo"
              className="text-body-sm text-ink-secondary"
            >
              {reason}
            </p>
          ) : null}
          <ServerError form={form} />
        </div>

        <p className="text-caption text-ink-secondary">
          Al confirmar guardamos el stock, y el pago lo coordinamos por
          WhatsApp.
        </p>
      </section>
    </div>
  );
}

function Section({
  id,
  title,
  guide,
  children,
}: {
  id: string;
  title: string;
  /** El paso de la ayuda guiada que la señala. */
  guide?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-4 rounded-card bg-surface p-5 shadow-md sm:p-6"
      data-ayuda={guide}
    >
      <h2 id={id} className="text-body-lg font-medium text-ink">
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * Un radio de verdad y a la vista: las flechas y el anuncio de «1 de 2» salen
 * del navegador. La tarjeta entera es la etiqueta.
 */
function RadioCard({
  name,
  selectedId,
  onSelect,
  title,
  detail,
}: {
  name: string;
  selectedId: boolean;
  onSelect: () => void;
  title: string;
  detail: string;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer gap-3 rounded-image border border-border bg-surface p-4",
        "transition-colors duration-150",
        "has-checked:border-brand has-checked:bg-brand-tint",
        "has-focus-visible:shadow-focus",
      )}
    >
      <input
        type="radio"
        name={name}
        checked={selectedId}
        onChange={onSelect}
        className="mt-0.5 size-5 shrink-0 accent-brand"
      />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-body font-medium text-ink">{title}</span>
        <span className="text-body-sm text-ink-secondary">{detail}</span>
      </span>
    </label>
  );
}

function UnverifiedEmail({ email }: { email: string }) {
  const [resending, startTransition] = useTransition();
  const [resent, setResent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resend = () => {
    setError(null);
    startTransition(async () => {
      const r = await resendVerification({ email, returnTo: "/checkout" });
      if (r.ok) setResent(true);
      else setError(r.message);
    });
  };

  return (
    <div
      role="status"
      className="flex flex-col items-start gap-3 rounded-image bg-warning-tint p-4"
    >
      <p className="text-body-sm text-ink">
        Antes de confirmar necesitás verificar tu email. Abrí el enlace que te
        mandamos a <span className="font-medium">{email}</span>.
      </p>
      {resent ? (
        <p className="text-body-sm text-success">Listo, te mandamos otro.</p>
      ) : (
        <Button
          type="button"
          variant="secondary"
          size="md"
          loading={resending}
          loadingLabel="Reenviando"
          onClick={resend}
        >
          No me llegó, reenviar
        </Button>
      )}
      <FieldError>{error}</FieldError>
    </div>
  );
}
