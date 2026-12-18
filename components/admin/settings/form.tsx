"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useId, useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import type { z } from "zod";

import { SaveStatus } from "@/components/admin/save-status";
import { CardSection, SectionCard } from "@/components/admin/card";
import {
  OptionalLabel,
  TextAreaField,
  TextField,
} from "@/components/admin/form";
import { ServerError, useClearServerError } from "@/components/ui/server-error";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  controlProps,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { formatCuit } from "@/lib/cuit";
import type { Scene } from "@/lib/scenes";
import { applyServerErrors } from "@/lib/form";
import { localPhone } from "@/lib/phone";
import { saveSiteSettings } from "@/modules/settings/actions";
import type { SiteSettings } from "@/modules/settings/queries";
import { siteSettingsFormInput } from "@/modules/settings/schemas";

/**
 * Las escenas por fecha (RF-38), en el orden del año. El período escrito lo
 * trae la página, del mismo lugar que decide cuándo se encienden.
 */
const DATES = [
  { scene: "pascua", name: "Pascua", column: "easterScene" },
  { scene: "halloween", name: "Halloween", column: "halloweenScene" },
  { scene: "navidad", name: "Navidad", column: "christmasScene" },
] as const satisfies readonly {
  scene: Scene;
  name: string;
  column: keyof SiteSettings;
}[];

/**
 * Configuración del sitio — RF-20. La fila puede no existir todavía: la
 * escribe este formulario la primera vez que se guarda.
 */
export function SettingsForm({
  settings,
  defaultThreshold,
  periods,
}: {
  /** `null` = todavía no se guardó nunca. */
  settings: SiteSettings | null;
  /** El que usa el sistema mientras la fila no existe. */
  defaultThreshold: number;
  /** Cada período escrito, «Del 1 de diciembre al 7 de enero.». */
  periods: Record<Scene, string>;
}) {
  const baseId = useId();
  const [submitting, startTransition] = useTransition();
  /** `null` mientras la fila no exista: no hay nada guardado con qué comparar. */
  const [saved, setSaved] = useState(settings !== null);
  const [justSaved, setJustSaved] = useState(false);
  const form = useForm<
    z.input<typeof siteSettingsFormInput>,
    unknown,
    z.output<typeof siteSettingsFormInput>
  >({
    resolver: zodResolver(siteSettingsFormInput),
    defaultValues: formValues(settings, defaultThreshold),
  });
  useClearServerError(form);
  const { control } = form;

  // Comparado con lo último guardado: tocar un campo apaga la confirmación y
  // volver atrás la enciende.
  const unchanged = saved && !form.formState.isDirty;

  const submit = form.handleSubmit(({ lowStockThreshold }) => {
    setJustSaved(false);

    startTransition(async () => {
      // Lo escrito, salvo el umbral: el servidor lo vuelve a transformar.
      const v = form.getValues();
      const result = await saveSiteSettings({
        whatsappNumber: v.whatsappNumber,
        instagramUrl: v.instagramUrl ?? "",
        facebookUrl: v.facebookUrl ?? "",
        adminNotificationEmail: v.adminNotificationEmail,
        lowStockThreshold,
        easterScene: v.easterScene ?? true,
        halloweenScene: v.halloweenScene ?? true,
        christmasScene: v.christmasScene ?? true,
        sellerName: v.sellerName ?? "",
        sellerTaxId: v.sellerTaxId ?? "",
        sellerAddress: v.sellerAddress ?? "",
        dataFiscalUrl: v.dataFiscalUrl ?? "",
      });

      if (!result.ok) {
        applyServerErrors(form.setError, result);
        return;
      }

      // Se pisan los campos con lo guardado: el número normalizado, el CUIT
      // con guiones y Data Fiscal como enlace confirman que se entendió.
      form.reset(formValues(result.data, defaultThreshold));
      setSaved(true);
      setJustSaved(true);
    });
  });

  return (
    // Una tarjeta con «Guardar» adentro y al pie (DESIGN.md, «Guardar»).
    <form onSubmit={submit} noValidate className="min-w-0">
      <SectionCard id="datos-de-la-tienda" title="Datos de la tienda">
        {saved ? null : <NotConfigured threshold={defaultThreshold} />}

        {/* RF-29: lo muestra el atajo [quien-vende] de las páginas legales. */}
        <CardSection
          first
          id="quien-vende"
          title="Quién vende"
          hint="Se muestra donde escribas [quien-vende] en una página legal. Completá los tres datos, o dejalos vacíos."
        >
          <TextField
            control={control}
            name="sellerName"
            label="Razón social o nombre"
            autoComplete="off"
            className="sm:max-w-96"
          />
          <TextField
            control={control}
            name="sellerTaxId"
            label="CUIT"
            inputMode="numeric"
            autoComplete="off"
            placeholder="20-12345678-6"
            className="tabular-nums sm:max-w-48"
          />
          <TextField
            control={control}
            name="sellerAddress"
            label="Domicilio"
            hint="Sale solo en las páginas legales, no en el pie."
            autoComplete="off"
            className="sm:max-w-96"
          />
          <TextAreaField
            control={control}
            name="dataFiscalUrl"
            label={<OptionalLabel>Data Fiscal</OptionalLabel>}
            hint="Pegá el código que te dio ARCA al completar el Formulario 960/D, o solo el enlace."
            rows={3}
            autoCapitalize="none"
            spellCheck={false}
          />
        </CardSection>

        {/* Lo que ve el comprador */}
        <CardSection
          id="contacto"
          title="Contacto"
          hint="Por dónde te contactan los compradores."
        >
          <TextField
            control={control}
            name="whatsappNumber"
            label="Número de WhatsApp"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            className="sm:max-w-64"
          />

          {/* Las redes se pegan como vengan y vuelven normalizadas. */}
          {(
            [
              ["instagramUrl", "Instagram"],
              ["facebookUrl", "Facebook"],
            ] as const
          ).map(([name, network]) => (
            <TextField
              key={name}
              control={control}
              name={name}
              label={
                <>
                  {network}
                  <span className="font-normal text-ink-secondary">
                    (opcional)
                  </span>
                </>
              }
              type="text"
              inputMode="url"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder={`${network.toLowerCase()}.com/anavende`}
              className="sm:max-w-96"
            />
          ))}
        </CardSection>

        {/* Las escenas por fecha */}
        <CardSection
          id="fechas"
          title="Fechas especiales"
          hint="En estas fechas la tienda se decora sola."
        >
          <ul className="flex flex-col gap-1">
            {DATES.map(({ scene, name, column }) => (
              <li key={scene} className="flex min-h-11 items-start gap-3 py-1">
                <Controller
                  control={control}
                  name={column}
                  render={({ field }) => (
                    <Checkbox
                      id={`${baseId}-${column}`}
                      ref={field.ref}
                      checked={field.value}
                      onCheckedChange={(v) => field.onChange(v === true)}
                      onBlur={field.onBlur}
                      aria-describedby={`${baseId}-${column}-ayuda`}
                      className="mt-0.5"
                    />
                  )}
                />
                <div className="flex flex-col gap-0.5">
                  <label
                    htmlFor={`${baseId}-${column}`}
                    className="text-body-sm font-medium text-ink"
                  >
                    {name}
                  </label>
                  <FieldDescription id={`${baseId}-${column}-ayuda`}>
                    {periods[scene]}
                  </FieldDescription>
                </div>
              </li>
            ))}
          </ul>
        </CardSection>

        {/* Lo que ve solo la vendedora */}
        <CardSection
          id="avisos"
          title="Avisos"
          hint="Los avisos que te manda la tienda."
        >
          <TextField
            control={control}
            name="adminNotificationEmail"
            label="Email para los avisos"
            hint="Acá te llegan las órdenes nuevas."
            type="email"
            autoComplete="off"
            className="sm:max-w-80"
          />

          <Controller
            control={control}
            name="lowStockThreshold"
            render={({ field, fieldState }) => {
              const aria = controlProps(
                `${baseId}-lowStockThreshold`,
                fieldState.invalid,
              );
              return (
                <Field>
                  <FieldLabel htmlFor={aria.id}>
                    Avisar «stock bajo» a partir de
                  </FieldLabel>
                  <div className="flex items-center gap-2">
                    <Input
                      {...field}
                      {...aria}
                      // La unidad está al lado del campo y no en la etiqueta:
                      // sin esto el lector de pantalla no dice de qué es el
                      // número.
                      aria-describedby={[
                        aria["aria-describedby"],
                        `${baseId}-unidades`,
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      // `inputMode` y no `type="number"`: la rueda del mouse
                      // cambiaría el umbral de todo el catálogo al bajar la
                      // página.
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={3}
                      className="w-20 tabular-nums"
                    />
                    <span
                      id={`${baseId}-unidades`}
                      className="text-body-sm text-ink-secondary"
                    >
                      unidades
                    </span>
                  </div>
                  <FieldError
                    id={`${aria.id}-error`}
                    errors={[fieldState.error]}
                  />
                </Field>
              );
            }}
          />
        </CardSection>

        <ServerError form={form} />

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
          {/* Por qué «Guardar» está apagado, escrito y no en un `title` (§8). */}
          <SaveStatus
            status={
              !unchanged
                ? "sin-guardar"
                : justSaved
                  ? "actualizado"
                  : "guardado"
            }
          />

          <Button
            type="submit"
            variant="brand"
            loading={submitting}
            loadingLabel="Guardando"
            disabled={unchanged}
          >
            Guardar cambios
          </Button>
        </div>
      </SectionCard>
    </form>
  );
}

/**
 * Lo que muestran los campos. Sin el `+549`: el campo ya muestra el +54
 * (`Input`, `type="tel"`). Sin fila, el umbral que el sistema ya usa (otro
 * número haría que guardar sin tocar nada cambiara el listado) y las escenas
 * prendidas, que es lo que la tienda está haciendo (`ALL_ALLOWED`).
 */
function formValues(
  settings: SiteSettings | null,
  defaultThreshold: number,
): z.input<typeof siteSettingsFormInput> {
  return {
    whatsappNumber: localPhone(settings?.whatsappNumber ?? ""),
    instagramUrl: settings?.instagramUrl ?? "",
    facebookUrl: settings?.facebookUrl ?? "",
    adminNotificationEmail: settings?.adminNotificationEmail ?? "",
    lowStockThreshold: String(settings?.lowStockThreshold ?? defaultThreshold),
    easterScene: settings?.easterScene ?? true,
    halloweenScene: settings?.halloweenScene ?? true,
    christmasScene: settings?.christmasScene ?? true,
    sellerName: settings?.sellerName ?? "",
    sellerTaxId: settings?.sellerTaxId ? formatCuit(settings.sellerTaxId) : "",
    sellerAddress: settings?.sellerAddress ?? "",
    dataFiscalUrl: settings?.dataFiscalUrl ?? "",
  };
}

/**
 * El estado vacío (§8): la configuración nunca se guardó. Dice qué usa el
 * sistema mientras tanto, o los campos parecerían guardados.
 */
function NotConfigured({ threshold }: { threshold: number }) {
  return (
    <p className="rounded-panel-card border border-dashed border-border bg-surface-sunken px-4 py-3 text-body-sm text-ink-secondary">
      Todavía no guardaste la configuración. Hasta que lo hagas no hay número de
      WhatsApp para mostrar en la tienda, y el aviso de stock bajo se enciende
      con {threshold} unidades.
    </p>
  );
}
