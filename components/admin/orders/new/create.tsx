"use client";

import { Trash2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";

import { CardSection, SaveFooter, SectionCard } from "@/components/admin/card";
import {
  ADDRESS_FIELDS,
  AddressFields,
} from "@/components/admin/orders/new/address";
import { CustomerSearch } from "@/components/admin/orders/new/customer-search";
import { AddProducts } from "@/components/admin/orders/new/variant-search";
import { notify } from "@/components/ui/notice";
import { Button } from "@/components/ui/button";
import { Field, Option } from "@/components/admin/form";
import { todayInArgentina } from "@/lib/dates";
import { FieldError } from "@/components/ui/field-error";
import { Input, Textarea } from "@/components/ui/input";
import {
  type FormErrors,
  sectionErrors,
  readErrors,
  NO_ERRORS,
} from "@/lib/form";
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
import { MAX_NOTES_LENGTH } from "@/modules/orders/schemas-manual";
import { OTHER_LOCALITY } from "@/modules/users/addresses/constants";

/**
 * Pasarse del stock avisa y no bloquea (RF-24): una venta ya hecha se carga
 * igual. Una orden que nace activa sí necesita stock libre, y eso lo decide
 * el dominio (`manual.ts`).
 */

type Row = {
  /** Propio del renglón: la misma variante puede entrar dos veces, a precios
   *  distintos, y la clave de React no puede ser la variante. */
  key: string;
  variant: VariantForOrder;
  quantity: number;
  /** Texto, no número: es plata y se valida como texto (§7.1). */
  price: string;
};

type FormField =
  | "items"
  | "name"
  | "phone"
  | "email"
  | "delivery"
  | "address"
  | "notes"
  | "status"
  | "saleDate";

export function ManualOrderCreate() {
  const router = useRouter();
  const baseId = useId();
  const [saving, startTransition] = useTransition();
  const [errors, setErrors] = useState<FormErrors<FormField>>(NO_ERRORS);
  const [addressErrors, setAddressErrors] = useState<
    Partial<Record<string, string>>
  >({});

  const [rows, setRows] = useState<Row[]>([]);
  const [account, setAccount] = useState<CustomerForOrder | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [delivery, setDelivery] = useState<"envio" | "retiro">("retiro");
  // Finalizada por omisión: lo habitual es anotar una venta ya entregada.
  const [status, setStatus] = useState<"finalizada" | "activa">("finalizada");
  const [today] = useState(todayInArgentina);
  const [saleDate, setSaleDate] = useState(today);
  const [notes, setNotes] = useState("");

  /** `null` = escribir una dirección; un id = usar una guardada de la cuenta. */
  const [savedAddress, setSavedAddress] = useState<string | null>(null);
  const [address, setAddress] = useState(EMPTY_ADDRESS);

  // Normaliza lo escrito como la validación: «150000,50» ya suma.
  const total = sum(rows.map(rowSubtotal));

  // Se cuentan: el mismo color puede estar en dos renglones.
  const inOrder = new Map<string, number>();
  for (const r of rows) {
    const id = r.variant.variantId;
    inOrder.set(id, (inOrder.get(id) ?? 0) + 1);
  }

  function add(variant: VariantForOrder) {
    setRows((previous) => [
      ...previous,
      {
        key: `${variant.variantId}-${Date.now()}`,
        variant,
        quantity: 1,
        price: variant.price,
      },
    ]);
  }

  function chooseAccount(customer: CustomerForOrder) {
    setAccount(customer);
    // Completa lo vacío sin pisar lo ya escrito.
    setName((v) => v || customer.name);
    setPhone((v) => v || localPhone(customer.phone));
    setEmail((v) => v || customer.email);
    const first = customer.addresses[0];
    if (first) setSavedAddress(first.id);
  }

  function removeAccount() {
    setAccount(null);
    setSavedAddress(null);
  }

  const generalError = useRef<HTMLDivElement | null>(null);

  function goToFirstError(
    nextErrors: FormErrors<FormField>,
    ofAddress: Partial<Record<string, string>>,
  ) {
    // El primero que exista: «direccion» e «items» son secciones y no
    // controles, y la dirección escrita no está si se eligió una guardada.
    const candidates = [
      ...FIELDS.filter((c) => nextErrors.fields[c]).map(
        (c) => `${baseId}-${c}`,
      ),
      ...ADDRESS_FIELDS.filter((c) => ofAddress[c]).map(
        (c) => `${baseId}-address-${c}`,
      ),
    ];

    const control = candidates
      .map((id) => document.getElementById(id))
      .find((el) => el !== null);

    (control ?? generalError.current)?.focus();
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setErrors(NO_ERRORS);
    setAddressErrors({});

    const selected = account?.addresses.find((d) => d.id === savedAddress);
    const data = {
      items: rows.map((r) => ({
        variantId: r.variant.variantId,
        quantity: r.quantity,
        price: r.price,
      })),
      status,
      // Con activa no viaja: la venta ocurre el día en que se finalice.
      saleDate: status === "finalizada" ? saleDate : undefined,
      accountId: account?.id,
      name,
      phone,
      email,
      delivery,
      address:
        delivery === "envio"
          ? selected
            ? fromSavedAddress(selected)
            : address
          : undefined,
      notes,
    };

    startTransition(async () => {
      const r = await createManualOrder(data);
      if (!r.ok) {
        const nextErrors = readErrors<FormField>(r);
        const ofAddress = sectionErrors(r, "address");
        setErrors(nextErrors);
        setAddressErrors(ofAddress);
        goToFirstError(nextErrors, ofAddress);
        return;
      }
      notify(`Creaste la orden #${r.data.orderNumber}.`);
      router.push(`/admin/ordenes/${r.data.orderNumber}`);
    });
  }

  const e = errors.fields;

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
            <Field
              id={`${baseId}-name`}
              label="A nombre de"
              value={name}
              onValueChange={setName}
              error={e.name}
              autoComplete="off"
            />
            <Field
              id={`${baseId}-phone`}
              label="Teléfono"
              value={phone}
              onValueChange={setPhone}
              error={e.phone}
              type="tel"
              hint="Con característica, por ejemplo 2920 55 5555."
            />
          </div>
          <Field
            id={`${baseId}-email`}
            label="Email (opcional)"
            value={email}
            onValueChange={setEmail}
            error={e.email}
            type="email"
          />
        </CardSection>

        <CardSection id="productos" title="Productos">
          {rows.length === 0 ? (
            <p className="rounded-panel-card border border-dashed border-border px-3 py-6 text-center text-body-sm text-ink-secondary">
              Agregá los productos de la venta. Podés cambiarles el precio: lo
              que se guarda es lo que se cobró.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {rows.map((r) => (
                <OrderRow
                  key={r.key}
                  row={r}
                  status={status}
                  onChange={(changes) =>
                    setRows((previous) =>
                      previous.map((other) =>
                        other.key === r.key ? { ...other, ...changes } : other,
                      ),
                    )
                  }
                  onRemove={() =>
                    setRows((previous) =>
                      previous.filter((other) => other.key !== r.key),
                    )
                  }
                />
              ))}
            </ul>
          )}

          {/* Debajo de la lista: queda donde termina lo ya cargado. */}
          <AddProducts
            id={`${baseId}-items`}
            rows={rows.length}
            inOrder={inOrder}
            onSelect={add}
          />

          <FieldError id={`${baseId}-items-error`}>{e.items}</FieldError>

          {rows.length > 0 ? (
            <div className="flex items-baseline justify-between border-t border-border pt-3">
              <span className="text-body-sm text-ink">Total</span>
              <span className="text-body-lg font-medium text-ink tabular-nums">
                {formatMoney(total)}
              </span>
            </div>
          ) : null}
        </CardSection>

        <CardSection id="entrega" title="Entrega">
          <div className="grid gap-2 sm:grid-cols-2">
            <Option
              id={`${baseId}-delivery`}
              name="entrega"
              selected={delivery === "retiro"}
              onSelect={() => setDelivery("retiro")}
              title="Retira"
              detail="Lo pasa a buscar por el punto de entrega."
            />
            <Option
              name="entrega"
              selected={delivery === "envio"}
              onSelect={() => setDelivery("envio")}
              title="Envío"
              detail="Hace falta la dirección: sin ella la orden se lee como retiro."
            />
          </div>

          {delivery === "envio" ? (
            <div className="flex flex-col gap-3">
              {account && account.addresses.length > 0 ? (
                <div className="flex flex-col gap-2">
                  {account.addresses.map((d) => (
                    <Option
                      key={d.id}
                      name="direccion"
                      selected={savedAddress === d.id}
                      onSelect={() => setSavedAddress(d.id)}
                      title={d.label}
                      detail={`${d.street} ${d.number}${
                        d.apartment ? `, ${d.apartment}` : ""
                      } — ${d.city}`}
                    />
                  ))}
                  <Option
                    name="direccion"
                    selected={savedAddress === null}
                    onSelect={() => setSavedAddress(null)}
                    title="Otra dirección"
                    detail="Se escribe acá y no se guarda en su libreta."
                  />
                </div>
              ) : null}

              {savedAddress === null ? (
                <AddressFields
                  baseId={`${baseId}-address`}
                  values={address}
                  onChange={(changes) =>
                    setAddress((preview) => ({ ...preview, ...changes }))
                  }
                  errors={addressErrors}
                />
              ) : null}

              <FieldError id={`${baseId}-address-error`}>
                {e.address}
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
          <div className="grid gap-2 sm:grid-cols-2">
            <Option
              id={`${baseId}-status`}
              name="estado"
              selected={status === "finalizada"}
              onSelect={() => setStatus("finalizada")}
              title="Finalizada"
              detail="Ya se entregó y se cobró: descuenta el stock de una."
            />
            <Option
              name="estado"
              selected={status === "activa"}
              onSelect={() => setStatus("activa")}
              title="Activa"
              detail="Falta entregarla: reserva el stock hasta que la finalices."
            />
          </div>
          <FieldError id={`${baseId}-status-error`}>{e.status}</FieldError>

          {status === "finalizada" ? (
            // Sin límite hacia atrás: una venta olvidada puede llegar tarde.
            <div className="sm:max-w-56">
              <Field
                id={`${baseId}-saleDate`}
                label="Fecha de la venta"
                type="date"
                value={saleDate}
                onValueChange={setSaleDate}
                max={today}
                required
                error={e.saleDate}
              />
            </div>
          ) : null}
        </CardSection>

        <CardSection id="notas" title="Notas (opcional)">
          <Textarea
            id={`${baseId}-notes`}
            value={notes}
            aria-invalid={e.notes ? true : undefined}
            aria-describedby={e.notes ? `${baseId}-notes-error` : undefined}
            onChange={(ev) => setNotes(ev.target.value)}
            maxLength={MAX_NOTES_LENGTH}
            className="min-h-16"
            placeholder="Lo que haga falta recordar de esta venta."
          />
          <FieldError id={`${baseId}-notes-error`}>{e.notes}</FieldError>
        </CardSection>

        <div ref={generalError} tabIndex={-1} className="outline-none">
          <FieldError>{errors.general}</FieldError>
        </div>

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

/** En el orden en que se leen: es el orden en que se corrigen. */
const FIELDS: FormField[] = [
  "name",
  "phone",
  "email",
  "items",
  "delivery",
  "address",
  "status",
  "saleDate",
  "notes",
];

/** Cero mientras el precio no sea un monto. */
function rowSubtotal(r: Row): string {
  const price = normalizeAmount(r.price);
  return isMoney(price) ? multiply(price, r.quantity) : "0.00";
}

export const EMPTY_ADDRESS = {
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
  row,
  status,
  onChange,
  onRemove,
}: {
  row: Row;
  status: "activa" | "finalizada";
  onChange: (changes: Partial<Row>) => void;
  onRemove: () => void;
}) {
  const { variant, quantity, price } = row;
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

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-caption text-ink-secondary">Cantidad</span>
          <Input
            type="number"
            min={1}
            max={9999}
            value={quantity}
            onChange={(ev) =>
              onChange({
                quantity: Math.max(
                  1,
                  Number.parseInt(ev.target.value, 10) || 1,
                ),
              })
            }
            className="w-24"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-caption text-ink-secondary">
            Precio por unidad
          </span>
          <Input
            inputMode="decimal"
            value={price}
            onChange={(ev) => onChange({ price: ev.target.value })}
            className="w-32"
          />
        </label>

        <span className="ml-auto text-body-sm text-ink tabular-nums">
          {isMoney(normalizeAmount(price))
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
