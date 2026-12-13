"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Trash2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import {
  Controller,
  useFieldArray,
  useForm,
  useWatch,
  type Control,
} from "react-hook-form";
import type { z } from "zod";

import { CardSection, SaveFooter, SectionCard } from "@/components/admin/card";
import { AddressFields } from "@/components/admin/orders/new/address";
import { CustomerSearch } from "@/components/admin/orders/new/customer-search";
import { AddProducts } from "@/components/admin/orders/new/variant-search";
import { Option, OptionalLabel, TextField } from "@/components/admin/form";
import { ServerError, useClearServerError } from "@/components/ui/server-error";
import { notify } from "@/components/ui/notice";
import { useActionKey } from "@/components/ui/use-action-key";
import { Button } from "@/components/ui/button";
import { FieldError, controlProps } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { todayInArgentina } from "@/lib/dates";
import { applyServerErrors } from "@/lib/form";
import {
  normalizeAmount,
  formatMoney,
  isMoney,
  multiply,
  sum,
} from "@/lib/money";
import { localPhone } from "@/lib/phone";
import { createManualOrder } from "@/modules/orders/actions-manual";
import type {
  CustomerForOrder,
  VariantForOrder,
} from "@/modules/orders/queries-manual";
import {
  MAX_NOTES_LENGTH,
  manualOrderFormInput,
} from "@/modules/orders/schemas-manual";
import { OTHER_LOCALITY } from "@/modules/users/addresses/constants";

/**
 * Pasarse del stock avisa y no bloquea (RF-24): una venta ya hecha se carga
 * igual. Una orden que nace activa sí necesita stock libre, y eso lo decide
 * el dominio (`manual.ts`).
 */

type Values = z.input<typeof manualOrderFormInput>;
type OrderControl = Control<
  Values,
  unknown,
  z.output<typeof manualOrderFormInput>
>;
type Row = Values["items"][number];

export function ManualOrderCreate() {
  const router = useRouter();
  const baseId = useId();
  const [saving, startTransition] = useTransition();
  const sending = useActionKey();
  const [account, setAccount] = useState<CustomerForOrder | null>(null);
  const [today] = useState(todayInArgentina);

  const form = useForm<Values, unknown, z.output<typeof manualOrderFormInput>>({
    resolver: zodResolver(manualOrderFormInput),
    defaultValues: {
      items: [],
      // Finalizada por omisión: lo habitual es anotar una venta ya entregada.
      status: "finalizada",
      saleDate: today,
      name: "",
      phone: "",
      email: "",
      delivery: "retiro",
      /** `null` = escribir una dirección; un id = una guardada de la cuenta. */
      savedAddress: null,
      address: EMPTY_ADDRESS,
      notes: "",
    },
  });
  useClearServerError(form);
  const { control } = form;
  const { errors } = form.formState;
  const rows = useFieldArray({ control, name: "items" });
  const [items, status, delivery, savedAddress] = useWatch({
    control,
    name: ["items", "status", "delivery", "savedAddress"],
  });

  // Normaliza lo escrito como la validación: «150000,50» ya suma.
  const total = sum(items.map(rowSubtotal));

  // Se cuentan: el mismo color puede estar en dos renglones.
  const inOrder = new Map<string, number>();
  for (const r of items) {
    inOrder.set(r.variantId, (inOrder.get(r.variantId) ?? 0) + 1);
  }

  function add(variant: VariantForOrder) {
    rows.append(
      {
        variant,
        variantId: variant.variantId,
        quantity: "1",
        price: variant.price,
      },
      // Queda el foco en el buscador, que sigue abierto.
      { shouldFocus: false },
    );
  }

  function chooseAccount(customer: CustomerForOrder) {
    setAccount(customer);
    // Completa lo vacío sin pisar lo ya escrito.
    const fill = (name: "name" | "phone" | "email", value: string) => {
      if (!form.getValues(name)) {
        form.setValue(name, value, {
          shouldDirty: true,
          shouldValidate: form.formState.isSubmitted,
        });
      }
    };
    fill("name", customer.name);
    fill("phone", localPhone(customer.phone));
    fill("email", customer.email);
    const first = customer.addresses[0];
    if (first) form.setValue("savedAddress", first.id);
  }

  function removeAccount() {
    setAccount(null);
    form.setValue("savedAddress", null);
  }

  /** «Productos» no es un control: si es lo único que falla, va a su botón. */
  function focusItemsIfNothing() {
    if (!form.getFieldState("items").error) return;
    requestAnimationFrame(() => {
      const active = document.activeElement;
      if (
        active === null ||
        active === document.body ||
        active.closest("[type=submit]")
      ) {
        document.getElementById(`${baseId}-items`)?.focus();
      }
    });
  }

  const save = () => {
    // Lo escrito: el servidor lo vuelve a validar con su esquema.
    const v = form.getValues();
    const selected = account?.addresses.find((d) => d.id === v.savedAddress);
    const data = {
      idempotencyKey: sending.key,
      items: v.items.map((r) => ({
        variantId: r.variantId,
        quantity: Number.parseInt(r.quantity.trim(), 10),
        price: r.price,
      })),
      status: v.status,
      // Con activa no viaja: la venta ocurre el día en que se finalice.
      saleDate: v.status === "finalizada" ? v.saleDate : undefined,
      accountId: account?.id,
      name: v.name,
      phone: v.phone,
      email: v.email,
      delivery: v.delivery,
      address:
        v.delivery === "envio"
          ? selected
            ? fromSavedAddress(selected)
            : v.address
          : undefined,
      notes: v.notes,
    };

    startTransition(async () => {
      const r = await createManualOrder(data);
      if (!r.ok) {
        // Con una dirección guardada, sus campos no están en pantalla.
        const writing = form.getValues("savedAddress") === null;
        applyServerErrors(
          form.setError,
          r,
          (path) => writing || !path.startsWith("address."),
        );
        focusItemsIfNothing();
        return;
      }
      // Volver atrás puede traer esta pantalla de la caché: con la misma
      // clave, la venta siguiente devolvería esta orden (TS §8.5).
      sending.renew();
      notify(`Creaste la orden #${r.data.orderNumber}.`);
      router.push(`/admin/ordenes/${r.data.orderNumber}`);
    });
  };
  const submit = form.handleSubmit(save, focusItemsIfNothing);

  return (
    <form onSubmit={submit} noValidate className="min-w-0">
      <SectionCard id="datos-de-la-orden" title="Datos de la orden">
        <CardSection
          first
          id="comprador"
          title="Comprador"
          hint="Si tiene cuenta, asociala para que la vea en «Mis compras»."
        >
          <CustomerSearch
            selected={account}
            onSelect={chooseAccount}
            onRemove={removeAccount}
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              control={control}
              name="name"
              id={`${baseId}-name`}
              label="A nombre de"
              autoComplete="off"
            />
            <TextField
              control={control}
              name="phone"
              id={`${baseId}-phone`}
              label="Teléfono"
              type="tel"
              hint="Con característica, por ejemplo 2920 55 5555."
            />
          </div>
          <TextField
            control={control}
            name="email"
            id={`${baseId}-email`}
            label={<OptionalLabel>Email</OptionalLabel>}
            type="email"
          />
        </CardSection>

        <CardSection id="productos" title="Productos">
          {rows.fields.length === 0 ? (
            <p className="rounded-panel-card border border-dashed border-border px-3 py-6 text-center text-body-sm text-ink-secondary">
              Agregá los productos de la venta. Podés cambiarles el precio: lo
              que se guarda es lo que se cobró.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {rows.fields.map((r, index) => (
                <OrderRow
                  key={r.id}
                  control={control}
                  index={index}
                  id={`${baseId}-items-${index}`}
                  variant={r.variant}
                  status={status}
                  onRemove={() => rows.remove(index)}
                />
              ))}
            </ul>
          )}

          {/* Debajo de la lista: queda donde termina lo ya cargado. */}
          <AddProducts
            id={`${baseId}-items`}
            rows={rows.fields.length}
            inOrder={inOrder}
            onSelect={add}
          />

          <FieldError id={`${baseId}-items-error`}>
            {errors.items?.message ?? errors.items?.root?.message}
          </FieldError>

          {rows.fields.length > 0 ? (
            <div className="flex items-baseline justify-between border-t border-border pt-3">
              <span className="text-body-sm text-ink">Total</span>
              <span className="text-body-lg font-medium text-ink tabular-nums">
                {formatMoney(total)}
              </span>
            </div>
          ) : null}
        </CardSection>

        <CardSection id="entrega" title="Entrega">
          <Controller
            control={control}
            name="delivery"
            render={({ field }) => (
              <div className="grid gap-2 sm:grid-cols-2">
                <Option
                  id={`${baseId}-delivery`}
                  ref={field.ref}
                  name="entrega"
                  selected={field.value === "retiro"}
                  onSelect={() => field.onChange("retiro")}
                  title="Retira"
                  detail="Lo pasa a buscar por el punto de entrega."
                />
                <Option
                  name="entrega"
                  selected={field.value === "envio"}
                  onSelect={() => field.onChange("envio")}
                  title="Envío"
                  detail="Hace falta la dirección: sin ella la orden se lee como retiro."
                />
              </div>
            )}
          />

          {delivery === "envio" ? (
            <div className="flex flex-col gap-3">
              {account && account.addresses.length > 0 ? (
                <Controller
                  control={control}
                  name="savedAddress"
                  render={({ field }) => (
                    <div className="flex flex-col gap-2">
                      {account.addresses.map((d) => (
                        <Option
                          key={d.id}
                          name="direccion"
                          selected={field.value === d.id}
                          onSelect={() => field.onChange(d.id)}
                          title={d.label}
                          detail={`${d.street} ${d.number}${
                            d.apartment ? `, ${d.apartment}` : ""
                          } — ${d.city}`}
                        />
                      ))}
                      <Option
                        name="direccion"
                        selected={field.value === null}
                        onSelect={() => field.onChange(null)}
                        title="Otra dirección"
                        detail="Se escribe acá y no se guarda en su libreta."
                      />
                    </div>
                  )}
                />
              ) : null}

              {savedAddress === null ? (
                <AddressFields control={control} baseId={`${baseId}-address`} />
              ) : null}

              <FieldError id={`${baseId}-address-error`}>
                {errors.address?.message}
              </FieldError>
            </div>
          ) : null}
        </CardSection>

        <CardSection
          id="como-queda"
          title="Cómo queda la orden"
          hint="De esto depende qué pasa con el stock."
          data-ayuda="como-queda"
        >
          <Controller
            control={control}
            name="status"
            render={({ field, fieldState }) => (
              <>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Option
                    id={`${baseId}-status`}
                    ref={field.ref}
                    name="estado"
                    selected={field.value === "finalizada"}
                    onSelect={() => field.onChange("finalizada")}
                    title="Finalizada"
                    detail="Ya se entregó y se cobró: descuenta el stock de una."
                  />
                  <Option
                    name="estado"
                    selected={field.value === "activa"}
                    onSelect={() => field.onChange("activa")}
                    title="Activa"
                    detail="Falta entregarla: reserva el stock hasta que la finalices."
                  />
                </div>
                <FieldError
                  id={`${baseId}-status-error`}
                  errors={[fieldState.error]}
                />
              </>
            )}
          />

          {status === "finalizada" ? (
            // Sin límite hacia atrás: una venta olvidada puede llegar tarde.
            <TextField
              control={control}
              name="saleDate"
              id={`${baseId}-saleDate`}
              label="Fecha de la venta"
              type="date"
              max={today}
              required
              fieldClassName="sm:max-w-56"
            />
          ) : null}
        </CardSection>

        <CardSection id="notas" title="Notas (opcional)">
          <Controller
            control={control}
            name="notes"
            render={({ field, fieldState }) => (
              <>
                <Textarea
                  {...field}
                  value={field.value ?? ""}
                  {...controlProps(`${baseId}-notes`, fieldState.invalid)}
                  maxLength={MAX_NOTES_LENGTH}
                  className="min-h-16"
                  placeholder="Lo que haga falta recordar de esta venta."
                />
                <FieldError
                  id={`${baseId}-notes-error`}
                  errors={[fieldState.error]}
                />
              </>
            )}
          />
        </CardSection>

        <ServerError form={form} />

        {/* Cancelar es un enlace: no hace nada, va a otro lado. */}
        <SaveFooter>
          <Button asChild variant="tertiary">
            <Link href="/admin/ordenes">Cancelar</Link>
          </Button>
          <Button
            type="submit"
            variant="brand"
            loading={saving}
            loadingLabel="Guardando"
          >
            Cargar la orden
          </Button>
        </SaveFooter>
      </SectionCard>
    </form>
  );
}

/** Cero mientras el precio no sea un monto. */
function rowSubtotal(r: Pick<Row, "price" | "quantity">): string {
  const price = normalizeAmount(r.price);
  const quantity = toQuantity(r.quantity);
  return isMoney(price) && quantity > 0 ? multiply(price, quantity) : "0.00";
}

/** Cero mientras no sea un entero. */
function toQuantity(written: string): number {
  return /^\d{1,5}$/.test(written.trim())
    ? Number.parseInt(written.trim(), 10)
    : 0;
}

const EMPTY_ADDRESS = {
  recipientName: "",
  phone: "",
  street: "",
  number: "",
  apartment: "",
  locality: "Viedma",
  otherLocality: "",
  otherProvince: "",
  notes: "",
};

function fromSavedAddress(d: {
  recipientName: string;
  phone: string;
  street: string;
  number: string;
  apartment?: string | null;
  notes?: string | null;
  city: string;
  province: string;
}) {
  const known = ["Viedma", "Carmen de Patagones", "San Javier", "El Cóndor"];
  const isKnown = known.includes(d.city);

  return {
    recipientName: d.recipientName,
    phone: localPhone(d.phone),
    street: d.street,
    number: d.number,
    apartment: d.apartment ?? "",
    locality: isKnown ? d.city : OTHER_LOCALITY,
    otherLocality: isKnown ? "" : d.city,
    otherProvince: isKnown ? "" : d.province,
    notes: d.notes ?? "",
  };
}

/**
 * El aviso de stock mira el total si la orden nace finalizada y el disponible
 * si nace activa (TS §8.1).
 */
function OrderRow({
  control,
  index,
  id,
  variant,
  status,
  onRemove,
}: {
  control: OrderControl;
  index: number;
  id: string;
  variant: VariantForOrder;
  status: "activa" | "finalizada";
  onRemove: () => void;
}) {
  const row = useWatch({ control, name: `items.${index}` });
  const quantity = toQuantity(row.quantity);
  const counter = status === "activa" ? variant.available : variant.stock;
  const exceeds = quantity > counter;

  return (
    <li className="flex flex-col gap-2 rounded-panel-card border border-border bg-surface p-3">
      <div className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 flex-col">
          <span className="text-body-sm font-medium text-ink">
            {variant.name}
            {variant.color ? (
              <span className="font-normal text-ink-secondary">
                {" "}
                · {variant.color}
              </span>
            ) : null}
          </span>
          <span className="text-caption text-ink-secondary">
            {variant.brand}
            {variant.inactive ? " · dado de baja" : ""}
          </span>
        </span>

        <Button
          type="button"
          variant="destructive-ghost"
          size="icon"
          onClick={onRemove}
        >
          <Trash2 aria-hidden />
          <span className="sr-only">Quitar {variant.name}</span>
        </Button>
      </div>

      <div className="flex flex-wrap items-start gap-3">
        <Controller
          control={control}
          name={`items.${index}.quantity`}
          render={({ field, fieldState }) => {
            const aria = controlProps(`${id}-quantity`, fieldState.invalid);
            return (
              <div className="flex flex-col gap-1">
                <label
                  htmlFor={aria.id}
                  className="text-caption text-ink-secondary"
                >
                  Cantidad
                </label>
                <Input
                  {...field}
                  {...aria}
                  type="number"
                  min={1}
                  max={9999}
                  className="w-24"
                />
                <FieldError
                  id={`${aria.id}-error`}
                  errors={[fieldState.error]}
                  className="max-w-48"
                />
              </div>
            );
          }}
        />

        <Controller
          control={control}
          name={`items.${index}.price`}
          render={({ field, fieldState }) => {
            const aria = controlProps(`${id}-price`, fieldState.invalid);
            return (
              <div className="flex flex-col gap-1">
                <label
                  htmlFor={aria.id}
                  className="text-caption text-ink-secondary"
                >
                  Precio por unidad
                </label>
                <Input
                  {...field}
                  {...aria}
                  inputMode="decimal"
                  className="w-32"
                />
                <FieldError
                  id={`${aria.id}-error`}
                  errors={[fieldState.error]}
                  className="max-w-48"
                />
              </div>
            );
          }}
        />

        <span className="ml-auto self-end text-body-sm text-ink tabular-nums">
          {isMoney(normalizeAmount(row.price))
            ? formatMoney(rowSubtotal(row))
            : "—"}
        </span>
      </div>

      {exceeds ? (
        // Advierte y no bloquea (RF-24): el stock queda en negativo, como
        // discrepancia (§5.4).
        <p className="flex items-start gap-1.5 rounded-panel-control bg-warning-tint px-2 py-1.5 text-caption text-warning">
          <TriangleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
          <span>
            {status === "activa"
              ? `Hay ${counter} disponible${counter === 1 ? "" : "s"}: como activa no se va a poder reservar. Si ya se entregó, cargala como finalizada.`
              : `El sistema tiene ${counter}. Se va a cargar igual y el stock queda en ${counter - quantity}, marcado como discrepancia.`}
          </span>
        </p>
      ) : null}
    </li>
  );
}
