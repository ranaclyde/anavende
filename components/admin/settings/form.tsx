"use client";

import { useId, useRef, useState, useTransition } from "react";

import { SaveStatus } from "@/components/admin/save-status";
import { CardSection, SectionCard } from "@/components/admin/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { FieldHint, Label } from "@/components/ui/label";
import type { Scene } from "@/lib/scenes";
import { readErrors, NO_ERRORS, type FormErrors } from "@/lib/form";
import { localPhone } from "@/lib/phone";
import { saveSiteSettings } from "@/modules/settings/actions";
import { THRESHOLD_HINT, INTEGER_PATTERN } from "@/modules/settings/limits";
import type { SiteSettings } from "@/modules/settings/queries";

/** En el orden en que se ven: al fallar el envío el foco va al primero con error. */
const FIELDS = [
  "whatsappNumber",
  "instagramUrl",
  "facebookUrl",
  "adminNotificationEmail",
  "lowStockThreshold",
] as const;

type Field = (typeof FIELDS)[number];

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

type Column = (typeof DATES)[number]["column"];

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
  const [errors, setErrors] = useState<FormErrors<Field>>(NO_ERRORS);

  /**
   * Lo último que se sabe guardado: lo que devuelve la acción, no lo enviado
   * (el número vuelve normalizado a `+549…`).
   */
  const [saved, setSaved] = useState(settings);
  const [justSaved, setJustSaved] = useState(false);

  // Sin el `+549`: el campo ya muestra el +54 (`Input`, `type="tel"`).
  const [whatsapp, setWhatsapp] = useState(
    localPhone(settings?.whatsappNumber ?? ""),
  );
  const [instagram, setInstagram] = useState(settings?.instagramUrl ?? "");
  const [facebook, setFacebook] = useState(settings?.facebookUrl ?? "");
  const [email, setEmail] = useState(settings?.adminNotificationEmail ?? "");
  // Se muestra el umbral que el sistema ya usa: otro número haría que guardar
  // sin tocar nada cambiara el listado.
  const [threshold, setThreshold] = useState(
    String(settings?.lowStockThreshold ?? defaultThreshold),
  );
  // Sin fila, prendidas: es lo que la tienda está haciendo (`ALL_ALLOWED`).
  const [scenes, setScenes] = useState<Record<Column, boolean>>({
    easterScene: settings?.easterScene ?? true,
    halloweenScene: settings?.halloweenScene ?? true,
    christmasScene: settings?.christmasScene ?? true,
  });

  const generalError = useRef<HTMLDivElement | null>(null);

  /**
   * Se calcula durante el render: tocar un campo apaga la confirmación y
   * volver atrás la enciende.
   */
  const unchanged =
    saved !== null &&
    whatsapp === localPhone(saved.whatsappNumber) &&
    instagram === (saved.instagramUrl ?? "") &&
    facebook === (saved.facebookUrl ?? "") &&
    email === saved.adminNotificationEmail &&
    threshold === String(saved.lowStockThreshold) &&
    DATES.every(({ column }) => scenes[column] === saved[column]);

  // `conAyuda: false` para los campos sin ayuda, o `aria-describedby` apunta
  // a un id que no existe.
  const field = (name: Field, withHint = true) => ({
    id: `${baseId}-${name}`,
    "aria-invalid": Boolean(errors.fields[name]) || undefined,
    "aria-describedby": errors.fields[name]
      ? `${baseId}-${name}-error`
      : withHint
        ? `${baseId}-${name}-ayuda`
        : undefined,
  });

  /**
   * Escribir en un campo apaga su error y el general: si no, corregir el valor
   * hasta igualar lo guardado apaga «Guardar» y deja un error que no se puede
   * sacar de la pantalla.
   */
  const write =
    (name: Field, setValue: (v: string) => void) =>
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setValue(event.target.value);

      if (errors.fields[name] || errors.general) {
        setErrors((previous) => ({
          ...previous,
          general: null,
          fields: { ...previous.fields, [name]: undefined },
        }));
      }
    };

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setErrors(NO_ERRORS);
    setJustSaved(false);

    // Sin dígitos no hay número que mandar y `NaN` no sobrevive al viaje. El
    // mensaje es el mismo que daría el servidor.
    if (!INTEGER_PATTERN.test(threshold.trim())) {
      setErrors({
        ...NO_ERRORS,
        fields: { lowStockThreshold: THRESHOLD_HINT },
      });
      document.getElementById(`${baseId}-lowStockThreshold`)?.focus();
      return;
    }

    startTransition(async () => {
      const result = await saveSiteSettings({
        whatsappNumber: whatsapp,
        instagramUrl: instagram,
        facebookUrl: facebook,
        adminNotificationEmail: email,
        // `Number.parseInt` explícito, como pide la regla de lint (TS §7.1):
        // es un conteo, no un monto.
        lowStockThreshold: Number.parseInt(threshold.trim(), 10),
        ...scenes,
      });

      if (!result.ok) {
        const nextErrors = readErrors<Field>(result);
        setErrors(nextErrors);

        const first = FIELDS.find((c) => nextErrors.fields[c]);
        if (first) document.getElementById(`${baseId}-${first}`)?.focus();
        else generalError.current?.focus();
        return;
      }

      // Se pisan los campos con lo guardado: el número normalizado confirma
      // que se entendió.
      setSaved(result.data);
      setWhatsapp(localPhone(result.data.whatsappNumber));
      setInstagram(result.data.instagramUrl ?? "");
      setFacebook(result.data.facebookUrl ?? "");
      setEmail(result.data.adminNotificationEmail);
      setThreshold(String(result.data.lowStockThreshold));
      setScenes({
        easterScene: result.data.easterScene,
        halloweenScene: result.data.halloweenScene,
        christmasScene: result.data.christmasScene,
      });
      setJustSaved(true);
    });
  }

  return (
    // Una tarjeta con «Guardar» adentro y al pie (DESIGN.md, «Guardar»).
    <form onSubmit={submit} noValidate className="min-w-0">
      <SectionCard id="datos-de-la-tienda" title="Datos de la tienda">
        {saved === null ? <NotConfigured threshold={defaultThreshold} /> : null}

        {/* Lo que ve el comprador */}
        <CardSection
          first
          id="contacto"
          title="Contacto"
          hint="Por dónde te contactan los compradores."
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={field("whatsappNumber").id}>
              Número de WhatsApp
            </Label>
            <Input
              {...field("whatsappNumber", false)}
              type="tel"
              inputMode="tel"
              autoComplete="off"
              value={whatsapp}
              onChange={write("whatsappNumber", setWhatsapp)}
              className="sm:max-w-64"
            />
            <FieldError id={`${baseId}-whatsappNumber-error`}>
              {errors.fields.whatsappNumber}
            </FieldError>
          </div>

          {/* Las redes se pegan como vengan y vuelven normalizadas. */}
          {(
            [
              ["instagramUrl", "Instagram", instagram, setInstagram],
              ["facebookUrl", "Facebook", facebook, setFacebook],
            ] as const
          ).map(([name, network, value, setValue]) => (
            <div key={name} className="flex flex-col gap-1.5">
              <Label htmlFor={field(name).id}>
                {network}
                <span className="font-normal text-ink-secondary">
                  (opcional)
                </span>
              </Label>
              <Input
                {...field(name, false)}
                type="text"
                inputMode="url"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                value={value}
                onChange={write(name, setValue)}
                placeholder={`${network.toLowerCase()}.com/anavende`}
                className="sm:max-w-96"
              />
              <FieldError id={`${baseId}-${name}-error`}>
                {errors.fields[name]}
              </FieldError>
            </div>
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
                <Checkbox
                  id={`${baseId}-${column}`}
                  checked={scenes[column]}
                  onCheckedChange={(v) =>
                    setScenes((previews) => ({
                      ...previews,
                      [column]: v === true,
                    }))
                  }
                  aria-describedby={`${baseId}-${column}-ayuda`}
                  className="mt-0.5"
                />
                <div className="flex flex-col gap-0.5">
                  <label
                    htmlFor={`${baseId}-${column}`}
                    className="text-body-sm font-medium text-ink"
                  >
                    {name}
                  </label>
                  <FieldHint id={`${baseId}-${column}-ayuda`}>
                    {periods[scene]}
                  </FieldHint>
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
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={field("adminNotificationEmail").id}>
              Email para los avisos
            </Label>
            <Input
              {...field("adminNotificationEmail")}
              type="email"
              autoComplete="off"
              value={email}
              onChange={write("adminNotificationEmail", setEmail)}
              className="sm:max-w-80"
            />
            {errors.fields.adminNotificationEmail ? (
              <FieldError id={`${baseId}-adminNotificationEmail-error`}>
                {errors.fields.adminNotificationEmail}
              </FieldError>
            ) : (
              <FieldHint id={`${baseId}-adminNotificationEmail-ayuda`}>
                Acá te llegan las órdenes nuevas.
              </FieldHint>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={field("lowStockThreshold").id}>
              Avisar «stock bajo» a partir de
            </Label>
            <div className="flex items-center gap-2">
              <Input
                {...field("lowStockThreshold")}
                // La unidad está al lado del campo y no en la etiqueta: sin
                // esto el lector de pantalla no dice de qué es el número.
                aria-describedby={
                  errors.fields.lowStockThreshold
                    ? `${baseId}-lowStockThreshold-error ${baseId}-unidades`
                    : `${baseId}-unidades`
                }
                // `inputMode` y no `type="number"`: la rueda del mouse cambiaría
                // el umbral de todo el catálogo al bajar la página.
                inputMode="numeric"
                autoComplete="off"
                maxLength={3}
                value={threshold}
                onChange={write("lowStockThreshold", setThreshold)}
                className="w-20 tabular-nums"
              />
              <span
                id={`${baseId}-unidades`}
                className="text-body-sm text-ink-secondary"
              >
                unidades
              </span>
            </div>
            <FieldError id={`${baseId}-lowStockThreshold-error`}>
              {errors.fields.lowStockThreshold}
            </FieldError>
          </div>
        </CardSection>

        <div ref={generalError} tabIndex={-1} className="outline-none">
          <FieldError>{errors.general}</FieldError>
        </div>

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
