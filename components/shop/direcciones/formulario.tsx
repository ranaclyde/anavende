"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Input, Textarea } from "@/components/ui/input";
import { FieldHint, Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { readErrors, NO_ERRORS, type FormErrors } from "@/lib/form";
import { cn } from "@/lib/utils";
import {
  saveAddressChanges,
  saveNewAddress,
} from "@/modules/users/addresses/actions";
import {
  LOCALITIES,
  OTHER_LOCALITY,
  AREA_PROVINCES,
} from "@/modules/users/addresses/constants";

type Campo =
  | "label"
  | "recipientName"
  | "phone"
  | "street"
  | "number"
  | "apartment"
  | "locality"
  | "otherLocality"
  | "otherProvince"
  | "notes";

export type ValoresDeDireccion = Record<Campo, string>;

/**
 * Cargar o editar una dirección; también lo usa el checkout. Sin provincia ni
 * código postal: se deducen de la localidad, salvo con «Otra localidad cercana».
 */
export function FormularioDeDireccion({
  id,
  inicial,
  alGuardar,
  alCancelar,
}: {
  /** Con id, edita esa dirección; sin id, carga una nueva. */
  id?: string;
  inicial: ValoresDeDireccion;
  /** Solo al cargar una nueva: en vez de volver a la libreta, avisa el id. */
  alGuardar?: (id: string) => void;
  /**
   * Cancelar sin navegar. Con `alGuardar` y sin esto no hay «Cancelar»: en el
   * checkout sin direcciones no tiene a dónde volver.
   */
  alCancelar?: () => void;
}) {
  const router = useRouter();
  const [guardando, iniciar] = useTransition();
  const [errores, setErrores] = useState<FormErrors<Campo>>(NO_ERRORS);
  // Controlada solo para mostrar u ocultar los campos de «Otra».
  const [localidad, setLocalidad] = useState(inicial.locality);
  const esOtra = localidad === OTHER_LOCALITY;

  const enviar = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formulario = new FormData(e.currentTarget);
    const valor = (campo: Campo) => String(formulario.get(campo) ?? "");
    setErrores(NO_ERRORS);

    const datos = {
      label: valor("label"),
      recipientName: valor("recipientName"),
      phone: valor("phone"),
      street: valor("street"),
      number: valor("number"),
      apartment: valor("apartment"),
      locality: localidad,
      otherLocality: esOtra ? valor("otherLocality") : "",
      otherProvince: esOtra ? valor("otherProvince") : "",
      notes: valor("notes"),
    };

    iniciar(async () => {
      if (id) {
        const r = await saveAddressChanges({ id, ...datos });
        if (!r.ok) {
          setErrores(readErrors<Campo>(r));
          return;
        }
      } else {
        const r = await saveNewAddress(datos);
        if (!r.ok) {
          setErrores(readErrors<Campo>(r));
          return;
        }
        if (alGuardar) {
          alGuardar(r.data.id);
          return;
        }
      }

      router.push("/mi-cuenta/direcciones");
    });
  };

  const e = errores.fields;

  return (
    <form onSubmit={enviar} className="flex flex-col gap-5" noValidate>
      <CampoDeTexto
        nombre="label"
        etiqueta="Nombre de la dirección"
        valor={inicial.label}
        error={e.label}
        ayuda="Para reconocerla cuando elijas a dónde enviar: Casa, Trabajo…"
        placeholder="Casa"
      />

      <Fila>
        <CampoDeTexto
          nombre="recipientName"
          etiqueta="Quién la recibe"
          valor={inicial.recipientName}
          error={e.recipientName}
          autoComplete="name"
        />
        <CampoDeTexto
          nombre="phone"
          etiqueta="Teléfono"
          valor={inicial.phone}
          error={e.phone}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
        />
      </Fila>

      <Fila>
        <CampoDeTexto
          nombre="street"
          etiqueta="Calle"
          valor={inicial.street}
          error={e.street}
          autoComplete="address-line1"
        />
        <CampoDeTexto
          nombre="number"
          etiqueta="Altura"
          valor={inicial.number}
          error={e.number}
          className="sm:max-w-32"
          inputMode="numeric"
        />
      </Fila>

      <CampoDeTexto
        nombre="apartment"
        etiqueta="Piso o departamento (opcional)"
        valor={inicial.apartment}
        error={e.apartment}
        autoComplete="address-line2"
        placeholder="3° B"
      />

      <div className="flex flex-col gap-2">
        <Label htmlFor="locality">Localidad</Label>
        <Select
          id="locality"
          name="locality"
          value={localidad}
          onChange={(ev) => setLocalidad(ev.target.value)}
          aria-invalid={!!e.locality || undefined}
        >
          <option value="" disabled>
            Elegí la localidad
          </option>
          {LOCALITIES.map((l) => (
            <option key={l.name} value={l.name}>
              {l.name}
            </option>
          ))}
          <option value={OTHER_LOCALITY}>Otra localidad cercana</option>
        </Select>
        {e.locality ? (
          <FieldError>{e.locality}</FieldError>
        ) : (
          <FieldHint>
            Entregamos en Viedma, Carmen de Patagones y alrededores.
          </FieldHint>
        )}
      </div>

      {esOtra ? (
        <Fila>
          <CampoDeTexto
            nombre="otherLocality"
            etiqueta="Nombre de la localidad"
            valor={inicial.otherLocality}
            error={e.otherLocality}
            ayuda="La entrega se coordina con la vendedora por WhatsApp."
            autoComplete="address-level2"
          />
          <div className="flex flex-1 flex-col gap-2">
            <Label htmlFor="otherProvince">Provincia</Label>
            <Select
              id="otherProvince"
              name="otherProvince"
              defaultValue={inicial.otherProvince}
              aria-invalid={!!e.otherProvince || undefined}
            >
              <option value="" disabled>
                Elegí la provincia
              </option>
              {AREA_PROVINCES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>
            <FieldError>{e.otherProvince}</FieldError>
          </div>
        </Fila>
      ) : null}

      <div className="flex flex-col gap-2">
        <Label htmlFor="notes">Referencias (opcional)</Label>
        <Textarea
          id="notes"
          name="notes"
          defaultValue={inicial.notes}
          maxLength={200}
          aria-invalid={!!e.notes || undefined}
        />
        {e.notes ? (
          <FieldError>{e.notes}</FieldError>
        ) : (
          <FieldHint>
            Entre qué calles, cómo es la casa, qué timbre tocar.
          </FieldHint>
        )}
      </div>

      <FieldError>{errores.general}</FieldError>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
        <Button
          type="submit"
          variant="brand"
          size="lg"
          className="w-full sm:w-auto"
          loading={guardando}
          loadingLabel="Guardando"
        >
          Guardar dirección
        </Button>
        {alCancelar ? (
          <Button
            type="button"
            variant="tertiary"
            size="lg"
            onClick={alCancelar}
          >
            Cancelar
          </Button>
        ) : alGuardar ? null : (
          <Button asChild variant="tertiary" size="lg">
            <Link href="/mi-cuenta/direcciones">Cancelar</Link>
          </Button>
        )}
      </div>
    </form>
  );
}

function Fila({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:gap-4">{children}</div>
  );
}

function CampoDeTexto({
  nombre,
  etiqueta,
  valor,
  error,
  ayuda,
  className,
  ...props
}: {
  nombre: Campo;
  etiqueta: string;
  valor: string;
  error?: string;
  ayuda?: string;
  className?: string;
} & Omit<React.ComponentProps<"input">, "name" | "defaultValue" | "id">) {
  return (
    <div className={cn("flex flex-1 flex-col gap-2", className)}>
      <Label htmlFor={nombre}>{etiqueta}</Label>
      <Input
        id={nombre}
        name={nombre}
        defaultValue={valor}
        aria-invalid={!!error || undefined}
        {...props}
      />
      {error ? (
        <FieldError>{error}</FieldError>
      ) : ayuda ? (
        <FieldHint>{ayuda}</FieldHint>
      ) : null}
    </div>
  );
}
