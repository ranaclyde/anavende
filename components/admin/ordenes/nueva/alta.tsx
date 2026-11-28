"use client";

import { Trash2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";

import { CardSection, SaveFooter, SectionCard } from "@/components/admin/card";
import {
  CAMPOS_DE_DIRECCION,
  CamposDeDireccion,
} from "@/components/admin/ordenes/nueva/direccion";
import { BuscadorDeComprador } from "@/components/admin/ordenes/nueva/buscador-comprador";
import { AgregarProductos } from "@/components/admin/ordenes/nueva/buscador-variantes";
import { avisar } from "@/components/ui/aviso";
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

type Renglon = {
  /** Propio del renglón: la misma variante puede entrar dos veces, a precios
   *  distintos, y la clave de React no puede ser la variante. */
  key: string;
  variante: VariantForOrder;
  cantidad: number;
  /** Texto, no número: es plata y se valida como texto (§7.1). */
  precio: string;
};

type CampoDelFormulario =
  | "items"
  | "name"
  | "phone"
  | "email"
  | "delivery"
  | "address"
  | "notes"
  | "status"
  | "saleDate";

export function AltaDeOrdenManual() {
  const router = useRouter();
  const idBase = useId();
  const [guardando, iniciar] = useTransition();
  const [errores, setErrores] =
    useState<FormErrors<CampoDelFormulario>>(NO_ERRORS);
  const [erroresDeDireccion, setErroresDeDireccion] = useState<
    Partial<Record<string, string>>
  >({});

  const [renglones, setRenglones] = useState<Renglon[]>([]);
  const [cuenta, setCuenta] = useState<CustomerForOrder | null>(null);
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [email, setEmail] = useState("");
  const [entrega, setEntrega] = useState<"envio" | "retiro">("retiro");
  // Finalizada por omisión: lo habitual es anotar una venta ya entregada.
  const [estado, setEstado] = useState<"finalizada" | "activa">("finalizada");
  const [hoy] = useState(todayInArgentina);
  const [fechaDeVenta, setFechaDeVenta] = useState(hoy);
  const [notas, setNotas] = useState("");

  /** `null` = escribir una dirección; un id = usar una guardada de la cuenta. */
  const [direccionGuardada, setDireccionGuardada] = useState<string | null>(
    null,
  );
  const [direccion, setDireccion] = useState(DIRECCION_VACIA);

  // Normaliza lo escrito como la validación: «150000,50» ya suma.
  const total = sum(renglones.map(subtotalDelRenglon));

  // Se cuentan: el mismo color puede estar en dos renglones.
  const enLaOrden = new Map<string, number>();
  for (const r of renglones) {
    const id = r.variante.variantId;
    enLaOrden.set(id, (enLaOrden.get(id) ?? 0) + 1);
  }

  function agregar(variante: VariantForOrder) {
    setRenglones((previos) => [
      ...previos,
      {
        key: `${variante.variantId}-${Date.now()}`,
        variante,
        cantidad: 1,
        precio: variante.price,
      },
    ]);
  }

  function elegirCuenta(comprador: CustomerForOrder) {
    setCuenta(comprador);
    // Completa lo vacío sin pisar lo ya escrito.
    setNombre((v) => v || comprador.name);
    setTelefono((v) => v || localPhone(comprador.phone));
    setEmail((v) => v || comprador.email);
    const primera = comprador.addresses[0];
    if (primera) setDireccionGuardada(primera.id);
  }

  function quitarCuenta() {
    setCuenta(null);
    setDireccionGuardada(null);
  }

  const errorGeneral = useRef<HTMLDivElement | null>(null);

  function irAlPrimerError(
    nuevos: FormErrors<CampoDelFormulario>,
    deLaDireccion: Partial<Record<string, string>>,
  ) {
    // El primero que exista: «direccion» e «items» son secciones y no
    // controles, y la dirección escrita no está si se eligió una guardada.
    const candidatos = [
      ...CAMPOS.filter((c) => nuevos.fields[c]).map((c) => `${idBase}-${c}`),
      ...CAMPOS_DE_DIRECCION.filter((c) => deLaDireccion[c]).map(
        (c) => `${idBase}-address-${c}`,
      ),
    ];

    const control = candidatos
      .map((id) => document.getElementById(id))
      .find((el) => el !== null);

    (control ?? errorGeneral.current)?.focus();
  }

  function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    setErrores(NO_ERRORS);
    setErroresDeDireccion({});

    const elegida = cuenta?.addresses.find((d) => d.id === direccionGuardada);
    const datos = {
      items: renglones.map((r) => ({
        variantId: r.variante.variantId,
        quantity: r.cantidad,
        price: r.precio,
      })),
      status: estado,
      // Con activa no viaja: la venta ocurre el día en que se finalice.
      saleDate: estado === "finalizada" ? fechaDeVenta : undefined,
      accountId: cuenta?.id,
      name: nombre,
      phone: telefono,
      email,
      delivery: entrega,
      address:
        entrega === "envio"
          ? elegida
            ? deDireccionGuardada(elegida)
            : direccion
          : undefined,
      notes: notas,
    };

    iniciar(async () => {
      const r = await createManualOrder(datos);
      if (!r.ok) {
        const nuevos = readErrors<CampoDelFormulario>(r);
        const deLaDireccion = sectionErrors(r, "address");
        setErrores(nuevos);
        setErroresDeDireccion(deLaDireccion);
        irAlPrimerError(nuevos, deLaDireccion);
        return;
      }
      avisar(`Creaste la orden #${r.data.orderNumber}.`);
      router.push(`/admin/ordenes/${r.data.orderNumber}`);
    });
  }

  const e = errores.fields;

  return (
    <form onSubmit={enviar} noValidate className="min-w-0">
      <SectionCard id="datos-de-la-orden" title="Datos de la orden">
        <CardSection
          first
          id="comprador"
          title="Comprador"
          hint="Si tiene cuenta, asociala para que la vea en «Mis compras»."
        >
          <BuscadorDeComprador
            elegido={cuenta}
            alElegir={elegirCuenta}
            alQuitar={quitarCuenta}
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              id={`${idBase}-name`}
              label="A nombre de"
              value={nombre}
              onValueChange={setNombre}
              error={e.name}
              autoComplete="off"
            />
            <Field
              id={`${idBase}-phone`}
              label="Teléfono"
              value={telefono}
              onValueChange={setTelefono}
              error={e.phone}
              type="tel"
              hint="Con característica, por ejemplo 2920 55 5555."
            />
          </div>
          <Field
            id={`${idBase}-email`}
            label="Email (opcional)"
            value={email}
            onValueChange={setEmail}
            error={e.email}
            type="email"
          />
        </CardSection>

        <CardSection id="productos" title="Productos">
          {renglones.length === 0 ? (
            <p className="rounded-panel-card border border-dashed border-border px-3 py-6 text-center text-body-sm text-ink-secondary">
              Agregá los productos de la venta. Podés cambiarles el precio: lo
              que se guarda es lo que se cobró.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {renglones.map((r) => (
                <RenglonDeLaOrden
                  key={r.key}
                  renglon={r}
                  estado={estado}
                  alCambiar={(cambios) =>
                    setRenglones((previos) =>
                      previos.map((otro) =>
                        otro.key === r.key ? { ...otro, ...cambios } : otro,
                      ),
                    )
                  }
                  alQuitar={() =>
                    setRenglones((previos) =>
                      previos.filter((otro) => otro.key !== r.key),
                    )
                  }
                />
              ))}
            </ul>
          )}

          {/* Debajo de la lista: queda donde termina lo ya cargado. */}
          <AgregarProductos
            id={`${idBase}-items`}
            renglones={renglones.length}
            enLaOrden={enLaOrden}
            alElegir={agregar}
          />

          <FieldError id={`${idBase}-items-error`}>{e.items}</FieldError>

          {renglones.length > 0 ? (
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
              id={`${idBase}-delivery`}
              name="entrega"
              selected={entrega === "retiro"}
              onSelect={() => setEntrega("retiro")}
              title="Retira"
              detail="Lo pasa a buscar por el punto de entrega."
            />
            <Option
              name="entrega"
              selected={entrega === "envio"}
              onSelect={() => setEntrega("envio")}
              title="Envío"
              detail="Hace falta la dirección: sin ella la orden se lee como retiro."
            />
          </div>

          {entrega === "envio" ? (
            <div className="flex flex-col gap-3">
              {cuenta && cuenta.addresses.length > 0 ? (
                <div className="flex flex-col gap-2">
                  {cuenta.addresses.map((d) => (
                    <Option
                      key={d.id}
                      name="direccion"
                      selected={direccionGuardada === d.id}
                      onSelect={() => setDireccionGuardada(d.id)}
                      title={d.label}
                      detail={`${d.street} ${d.number}${
                        d.apartment ? `, ${d.apartment}` : ""
                      } — ${d.city}`}
                    />
                  ))}
                  <Option
                    name="direccion"
                    selected={direccionGuardada === null}
                    onSelect={() => setDireccionGuardada(null)}
                    title="Otra dirección"
                    detail="Se escribe acá y no se guarda en su libreta."
                  />
                </div>
              ) : null}

              {direccionGuardada === null ? (
                <CamposDeDireccion
                  idBase={`${idBase}-address`}
                  valores={direccion}
                  alCambiar={(cambios) =>
                    setDireccion((previa) => ({ ...previa, ...cambios }))
                  }
                  errores={erroresDeDireccion}
                />
              ) : null}

              <FieldError id={`${idBase}-address-error`}>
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
              id={`${idBase}-status`}
              name="estado"
              selected={estado === "finalizada"}
              onSelect={() => setEstado("finalizada")}
              title="Finalizada"
              detail="Ya se entregó y se cobró: descuenta el stock de una."
            />
            <Option
              name="estado"
              selected={estado === "activa"}
              onSelect={() => setEstado("activa")}
              title="Activa"
              detail="Falta entregarla: reserva el stock hasta que la finalices."
            />
          </div>
          <FieldError id={`${idBase}-status-error`}>{e.status}</FieldError>

          {estado === "finalizada" ? (
            // Sin límite hacia atrás: una venta olvidada puede llegar tarde.
            <div className="sm:max-w-56">
              <Field
                id={`${idBase}-saleDate`}
                label="Fecha de la venta"
                type="date"
                value={fechaDeVenta}
                onValueChange={setFechaDeVenta}
                max={hoy}
                required
                error={e.saleDate}
              />
            </div>
          ) : null}
        </CardSection>

        <CardSection id="notas" title="Notas (opcional)">
          <Textarea
            id={`${idBase}-notes`}
            value={notas}
            aria-invalid={e.notes ? true : undefined}
            aria-describedby={e.notes ? `${idBase}-notes-error` : undefined}
            onChange={(ev) => setNotas(ev.target.value)}
            maxLength={MAX_NOTES_LENGTH}
            className="min-h-16"
            placeholder="Lo que haga falta recordar de esta venta."
          />
          <FieldError id={`${idBase}-notes-error`}>{e.notes}</FieldError>
        </CardSection>

        <div ref={errorGeneral} tabIndex={-1} className="outline-none">
          <FieldError>{errores.general}</FieldError>
        </div>

        {/* Cancelar es un enlace: no hace nada, va a otro lado. */}
        <SaveFooter>
          <Button asChild variant="tertiary">
            <Link href="/admin/ordenes">Cancelar</Link>
          </Button>
          <Button
            type="submit"
            variant="brand"
            loading={guardando}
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
const CAMPOS: CampoDelFormulario[] = [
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
function subtotalDelRenglon(r: Renglon): string {
  const precio = normalizeAmount(r.precio);
  return isMoney(precio) ? multiply(precio, r.cantidad) : "0.00";
}

export const DIRECCION_VACIA = {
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

function deDireccionGuardada(d: {
  recipientName: string;
  phone: string;
  street: string;
  number: string;
  apartment?: string | null;
  notes?: string | null;
  city: string;
  province: string;
}) {
  const conocida = ["Viedma", "Carmen de Patagones", "San Javier", "El Cóndor"];
  const esConocida = conocida.includes(d.city);

  return {
    recipientName: d.recipientName,
    phone: localPhone(d.phone),
    street: d.street,
    number: d.number,
    apartment: d.apartment ?? "",
    locality: esConocida ? d.city : OTHER_LOCALITY,
    otherLocality: esConocida ? "" : d.city,
    otherProvince: esConocida ? "" : d.province,
    notes: d.notes ?? "",
  };
}

/**
 * El aviso de stock mira el total si la orden nace finalizada y el disponible
 * si nace activa (TS §8.1).
 */
function RenglonDeLaOrden({
  renglon,
  estado,
  alCambiar,
  alQuitar,
}: {
  renglon: Renglon;
  estado: "activa" | "finalizada";
  alCambiar: (cambios: Partial<Renglon>) => void;
  alQuitar: () => void;
}) {
  const { variante, cantidad, precio } = renglon;
  const contador = estado === "activa" ? variante.available : variante.stock;
  const seExcede = cantidad > contador;

  return (
    <li className="flex flex-col gap-2 rounded-panel-card border border-border bg-surface p-3">
      <div className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 flex-col">
          <span className="text-body-sm font-medium text-ink">
            {variante.name}
            {variante.color ? (
              <span className="font-normal text-ink-secondary">
                {" "}
                · {variante.color}
              </span>
            ) : null}
          </span>
          <span className="text-caption text-ink-secondary">
            {variante.brand}
            {variante.inactive ? " · dado de baja" : ""}
          </span>
        </span>

        <Button
          type="button"
          variant="destructive-ghost"
          size="icon"
          onClick={alQuitar}
        >
          <Trash2 aria-hidden />
          <span className="sr-only">Quitar {variante.name}</span>
        </Button>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-caption text-ink-secondary">Cantidad</span>
          <Input
            type="number"
            min={1}
            max={9999}
            value={cantidad}
            onChange={(ev) =>
              alCambiar({
                cantidad: Math.max(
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
            value={precio}
            onChange={(ev) => alCambiar({ precio: ev.target.value })}
            className="w-32"
          />
        </label>

        <span className="ml-auto text-body-sm text-ink tabular-nums">
          {isMoney(normalizeAmount(precio))
            ? formatMoney(subtotalDelRenglon(renglon))
            : "—"}
        </span>
      </div>

      {seExcede ? (
        // Advierte y no bloquea (RF-24): el stock queda en negativo, como
        // discrepancia (§5.4).
        <p className="flex items-start gap-1.5 rounded-panel-control bg-warning-tint px-2 py-1.5 text-caption text-warning">
          <TriangleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
          <span>
            {estado === "activa"
              ? `Hay ${contador} disponible${contador === 1 ? "" : "s"}: como activa no se va a poder reservar. Si ya se entregó, cargala como finalizada.`
              : `El sistema tiene ${contador}. Se va a cargar igual y el stock queda en ${contador - cantidad}, marcado como discrepancia.`}
          </span>
        </p>
      ) : null}
    </li>
  );
}
