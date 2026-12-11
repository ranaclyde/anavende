"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import type { z } from "zod";

import { Button } from "@/components/ui/button";
import {
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/ui/form-fields";
import { ServerError, useClearServerError } from "@/components/ui/server-error";
import { applyServerErrors } from "@/lib/form";
import {
  saveAddressChanges,
  saveNewAddress,
} from "@/modules/users/addresses/actions";
import {
  LOCALITIES,
  OTHER_LOCALITY,
  AREA_PROVINCES,
} from "@/modules/users/addresses/constants";
import { addressSchema } from "@/modules/users/addresses/schemas";

type Field =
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

export type AddressValues = Record<Field, string>;

/**
 * Cargar o editar una dirección; también lo usa el checkout. Sin provincia ni
 * código postal: se deducen de la localidad, salvo con «Otra localidad cercana».
 */
export function AddressForm({
  id,
  initialValues,
  onSave,
  onCancel,
}: {
  /** Con id, edita esa dirección; sin id, carga una nueva. */
  id?: string;
  initialValues: AddressValues;
  /** Solo al cargar una nueva: en vez de volver a la libreta, avisa el id. */
  onSave?: (id: string) => void;
  /**
   * Cancelar sin navegar. Con `onSave` y sin esto no hay «Cancelar»: en el
   * checkout sin direcciones no tiene a dónde volver.
   */
  onCancel?: () => void;
}) {
  const router = useRouter();
  const [saving, startTransition] = useTransition();
  const form = useForm<
    z.input<typeof addressSchema>,
    unknown,
    z.output<typeof addressSchema>
  >({
    resolver: (values, context, options) =>
      zodResolver(addressSchema)(withoutHiddenOther(values), context, options),
    defaultValues: initialValues,
  });
  useClearServerError(form);
  const { control } = form;
  const isOther = useWatch({ control, name: "locality" }) === OTHER_LOCALITY;

  const save = () => {
    // Lo escrito, no la salida del esquema: el servidor lo vuelve a validar.
    // Arranca con todos los campos en texto, y así sigue.
    const data = withoutHiddenOther(form.getValues() as AddressValues);

    startTransition(async () => {
      if (id) {
        const r = await saveAddressChanges({ id, ...data });
        if (!r.ok) {
          applyServerErrors(form.setError, r);
          return;
        }
      } else {
        const r = await saveNewAddress(data);
        if (!r.ok) {
          applyServerErrors(form.setError, r);
          return;
        }
        if (onSave) {
          onSave(r.data.id);
          return;
        }
      }

      router.push("/mi-cuenta/direcciones");
    });
  };

  return (
    <form
      onSubmit={(e) => form.handleSubmit(save)(e)}
      className="flex flex-col gap-5"
      noValidate
    >
      <TextField
        control={control}
        name="label"
        id="label"
        label="Nombre de la dirección"
        hint="Para reconocerla cuando elijas a dónde enviar: Casa, Trabajo…"
        placeholder="Casa"
      />

      <FieldRow>
        <TextField
          control={control}
          name="recipientName"
          id="recipientName"
          label="Quién la recibe"
          autoComplete="name"
          fieldClassName="flex-1"
        />
        <TextField
          control={control}
          name="phone"
          id="phone"
          label="Teléfono"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          fieldClassName="flex-1"
        />
      </FieldRow>

      <FieldRow>
        <TextField
          control={control}
          name="street"
          id="street"
          label="Calle"
          autoComplete="address-line1"
          fieldClassName="flex-1"
        />
        <TextField
          control={control}
          name="number"
          id="number"
          label="Altura"
          inputMode="numeric"
          fieldClassName="flex-1 sm:max-w-32"
        />
      </FieldRow>

      <TextField
        control={control}
        name="apartment"
        id="apartment"
        label="Piso o departamento (opcional)"
        autoComplete="address-line2"
        placeholder="3° B"
      />

      <SelectField
        control={control}
        name="locality"
        id="locality"
        label="Localidad"
        hint="Entregamos en Viedma, Carmen de Patagones y alrededores."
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
      </SelectField>

      {isOther ? (
        <FieldRow>
          <TextField
            control={control}
            name="otherLocality"
            id="otherLocality"
            label="Nombre de la localidad"
            hint="La entrega se coordina con la vendedora por WhatsApp."
            autoComplete="address-level2"
            fieldClassName="flex-1"
          />
          <SelectField
            control={control}
            name="otherProvince"
            id="otherProvince"
            label="Provincia"
            fieldClassName="flex-1"
          >
            <option value="" disabled>
              Elegí la provincia
            </option>
            {AREA_PROVINCES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </SelectField>
        </FieldRow>
      ) : null}

      <TextAreaField
        control={control}
        name="notes"
        id="notes"
        label="Referencias (opcional)"
        maxLength={200}
        hint="Entre qué calles, cómo es la casa, qué timbre tocar."
      />

      <ServerError form={form} />

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
        <Button
          type="submit"
          variant="brand"
          size="lg"
          className="w-full sm:w-auto"
          loading={saving}
          loadingLabel="Guardando"
        >
          Guardar dirección
        </Button>
        {onCancel ? (
          <Button type="button" variant="tertiary" size="lg" onClick={onCancel}>
            Cancelar
          </Button>
        ) : onSave ? null : (
          <Button asChild variant="tertiary" size="lg">
            <Link href="/mi-cuenta/direcciones">Cancelar</Link>
          </Button>
        )}
      </div>
    </form>
  );
}

/**
 * Lo escrito en «Otra» no se valida ni viaja si se eligió una localidad de la
 * lista: sus campos no están en pantalla, y un error ahí no tendría dónde
 * mostrarse.
 */
function withoutHiddenOther<V extends { locality?: string }>(values: V): V {
  return values.locality === OTHER_LOCALITY
    ? values
    : { ...values, otherLocality: "", otherProvince: "" };
}

function FieldRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:gap-4">{children}</div>
  );
}
