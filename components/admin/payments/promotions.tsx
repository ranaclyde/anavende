"use client";

import { useId, useState, useTransition } from "react";
import { CreditCard, Eye, EyeOff, Pencil, Plus, Trash2 } from "lucide-react";

import { FormSection, FormSections } from "@/components/admin/form";
import { avisar } from "@/components/ui/aviso";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { FieldHint, Label } from "@/components/ui/label";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetForm,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { shortDay, todayInArgentina } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { readErrors, NO_ERRORS, type FormErrors } from "@/lib/form";
import {
  normalizeAmount,
  installment,
  formatMoney,
  isMoney,
  isZero,
  money,
  toEditable,
} from "@/lib/money";
import {
  setPromotionActive,
  createPromotion,
  editPromotion,
  deletePromotion,
} from "@/modules/settings/actions";
import type {
  AdminPaymentMethod,
  AdminPromotion,
} from "@/modules/settings/queries";
import { promotionSource } from "@/modules/settings/promotions";
import { MAX_INSTALLMENTS, MIN_INSTALLMENTS } from "@/modules/settings/schemas";

/**
 * Las promociones de cuotas de un medio de pago — RF-40. Un drawer con dos
 * vistas, la lista y el formulario, y no uno encima de otro. La lista sale de
 * las props: no hay copia local que pueda quedar vieja.
 */
export function PaymentMethodPromotions({
  method,
  onClose,
}: {
  method: AdminPaymentMethod;
  onClose: () => void;
}) {
  /** `null` = la lista; `"nueva"` o una promoción = el formulario. */
  const [inForm, setInForm] = useState<AdminPromotion | "nueva" | null>(null);

  return (
    <Sheet open onOpenChange={(v) => !v && onClose()}>
      <SheetContent>
        {inForm === null ? (
          <List
            method={method}
            onCreate={() => setInForm("nueva")}
            onEdit={setInForm}
            onClose={onClose}
          />
        ) : (
          // La `key` monta un formulario nuevo por promoción (ver
          // `EdicionDeMedioDePago`).
          <Form
            key={inForm === "nueva" ? "nueva" : inForm.id}
            method={method}
            promotion={inForm === "nueva" ? null : inForm}
            onBack={() => setInForm(null)}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function List({
  method,
  onCreate,
  onEdit,
  onClose,
}: {
  method: AdminPaymentMethod;
  onCreate: () => void;
  onEdit: (p: AdminPromotion) => void;
  onClose: () => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<AdminPromotion | null>(null);

  const run = (fn: () => Promise<{ ok: boolean; message?: string }>) => {
    setError(null);
    startTransition(async () => {
      const r = await fn();
      if (!r.ok) setError(r.message ?? null);
    });
  };

  const deleteItem = (p: AdminPromotion) => {
    setToDelete(null);
    run(async () => {
      const r = await deletePromotion({ id: p.id });
      if (r.ok) avisar(`Borraste la promoción de ${p.installments} cuotas.`);
      return r;
    });
  };

  return (
    <>
      <SheetHeader>
        <SheetTitle>Cuotas con {method.name}</SheetTitle>
        {/* RN-01 en la primera línea, como en el medio de pago. */}
        <SheetDescription>
          La ficha de cada producto las muestra debajo del precio mientras estén
          vigentes. No cambian el precio ni cobran nada.
        </SheetDescription>
      </SheetHeader>

      <SheetBody>
        {method.isActive ? null : (
          <p className="mb-4 rounded-panel-control bg-warning-tint px-3 py-2 text-body-sm text-warning">
            {method.name} está desactivado: sus promociones no se ven en la
            tienda hasta que lo actives.
          </p>
        )}

        {error === null ? null : (
          <p role="alert" className="mb-4 text-body-sm text-danger">
            {error}
          </p>
        )}

        {method.promotions.length === 0 ? (
          <div className="flex flex-col items-start gap-3 rounded-panel-card border border-dashed border-border-strong p-4">
            <p className="text-body-sm text-ink-secondary">
              Todavía no cargaste ninguna. Una promoción como «3 cuotas sin
              interés en noviembre» se carga una vez y se apaga sola cuando
              vence.
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {method.promotions.map((p) => (
              <li
                key={p.id}
                className="flex items-start justify-between gap-3 rounded-panel-card border border-border bg-surface p-3"
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-ink">{summary(p)}</span>
                    <Status promotion={p} />
                  </div>
                  <span className="text-caption text-ink-secondary">
                    {validity(p)}
                    {p.minAmount
                      ? ` · Desde ${formatMoney(p.minAmount)}`
                      : null}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  <Button
                    variant="tertiary"
                    size="icon"
                    disabled={isPending}
                    onClick={() => onEdit(p)}
                    title="Editar"
                  >
                    <Pencil aria-hidden />
                    <span className="sr-only">Editar {summary(p)}</span>
                  </Button>
                  <Button
                    variant="tertiary"
                    size="icon"
                    disabled={isPending}
                    onClick={() =>
                      run(() =>
                        setPromotionActive({
                          id: p.id,
                          isActive: !p.isActive,
                        }),
                      )
                    }
                    title={p.isActive ? "Desactivar" : "Activar"}
                  >
                    {p.isActive ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                    <span className="sr-only">
                      {p.isActive ? "Desactivar" : "Activar"} {summary(p)}
                    </span>
                  </Button>
                  <Button
                    variant="destructive-ghost"
                    size="icon"
                    disabled={isPending}
                    onClick={() => setToDelete(p)}
                    title="Borrar"
                  >
                    <Trash2 aria-hidden />
                    <span className="sr-only">Borrar {summary(p)}</span>
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </SheetBody>

      <SheetFooter>
        <Button type="button" variant="secondary" onClick={onClose}>
          Cerrar
        </Button>
        <Button type="button" variant="brand" onClick={onCreate}>
          <Plus aria-hidden />
          Nueva promoción
        </Button>
      </SheetFooter>

      <Dialog
        open={toDelete !== null}
        onOpenChange={(open) => (open ? null : setToDelete(null))}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Borrar {toDelete ? summary(toDelete).toLowerCase() : null}
            </DialogTitle>
            <DialogDescription>
              No hay vuelta atrás. Si solo querés cortarla antes de que venza,
              desactivala: queda guardada para la próxima vez.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setToDelete(null)}>
              Cancelar
            </Button>
            <Button
              variant="destructive-solid"
              onClick={() => toDelete && deleteItem(toDelete)}
            >
              Borrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** «3 cuotas sin interés», «Plan Z: 3 cuotas con 15 % de recargo». */
function summary(
  p: Pick<AdminPromotion, "plan" | "installments" | "surcharge">,
): string {
  const installments = isZero(p.surcharge)
    ? `${p.installments} cuotas sin interés`
    : `${p.installments} cuotas con ${toEditable(p.surcharge)} % de recargo`;
  return p.plan ? `${p.plan}: ${installments}` : installments;
}

function validity(p: AdminPromotion): string {
  return p.endsOn
    ? `Del ${shortDay(p.startsOn)} al ${shortDay(p.endsOn)}`
    : `Desde el ${shortDay(p.startsOn)}, sin fecha de fin`;
}

/** Si hoy se ve. Desactivada gana a la fecha: es lo que ella decidió. */
function Status({ promotion: p }: { promotion: AdminPromotion }) {
  if (!p.isActive) return <Badge tone="neutral">Desactivada</Badge>;
  if (p.status === "vigente") return <Badge tone="success">Vigente</Badge>;
  if (p.status === "programada") return <Badge tone="info">Programada</Badge>;
  return <Badge tone="neutral">Vencida</Badge>;
}

type Field =
  "plan" | "installments" | "surcharge" | "startsOn" | "endsOn" | "minAmount";

/** El precio de la vista previa cuando la promoción no pide mínimo. */
const SAMPLE_PRICE = "100000.00";

function Form({
  method,
  promotion,
  onBack,
}: {
  method: AdminPaymentMethod;
  promotion: AdminPromotion | null;
  onBack: () => void;
}) {
  const id = useId();
  const [submitting, startTransition] = useTransition();
  const [errors, setErrors] = useState<FormErrors<Field>>(NO_ERRORS);

  const [plan, setPlan] = useState(promotion?.plan ?? "");
  const [installments, setInstallments] = useState(
    String(promotion?.installments ?? 3),
  );
  const [surcharge, setSurcharge] = useState(
    promotion && !isZero(promotion.surcharge)
      ? toEditable(promotion.surcharge)
      : "",
  );
  const [from, setFrom] = useState(promotion?.startsOn ?? todayInArgentina());
  const [to, setTo] = useState(promotion?.endsOn ?? "");
  const [minimum, setMinimum] = useState(
    promotion?.minAmount ? toEditable(promotion.minAmount) : "",
  );

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrors(NO_ERRORS);

    const fields = {
      plan,
      installments: Number.parseInt(installments, 10),
      surcharge,
      startsOn: from,
      endsOn: to,
      minAmount: minimum,
    };

    startTransition(async () => {
      const r = promotion
        ? await editPromotion({ id: promotion.id, ...fields })
        : await createPromotion({ paymentMethodId: method.id, ...fields });

      if (!r.ok) {
        setErrors(readErrors<Field>(r));
        return;
      }

      avisar(
        promotion
          ? "Guardaste la promoción."
          : `Creaste la promoción de ${fields.installments} cuotas con ${method.name}.`,
      );
      onBack();
    });
  };

  const previewData = preview(installments, surcharge, minimum);

  return (
    <>
      <SheetHeader>
        <SheetTitle>
          {promotion ? "Editar promoción" : "Nueva promoción"}
        </SheetTitle>
        <SheetDescription>Cuotas con {method.name}.</SheetDescription>
      </SheetHeader>

      <SheetForm onSubmit={submit} noValidate>
        <SheetBody>
          <FormSections>
            <FormSection title="Las cuotas">
              <Field
                id={`${id}-plan`}
                label="Plan"
                optional
                error={errors.fields.plan}
              >
                <Input
                  id={`${id}-plan`}
                  value={plan}
                  onChange={(e) => setPlan(e.target.value)}
                  maxLength={40}
                  autoFocus
                  aria-invalid={!!errors.fields.plan || undefined}
                  aria-describedby={
                    errors.fields.plan ? `${id}-plan-e` : `${id}-plan-ayuda`
                  }
                />
                {errors.fields.plan ? null : (
                  <FieldHint id={`${id}-plan-ayuda`}>
                    Como el Plan Z de NaranjaX.
                  </FieldHint>
                )}
              </Field>

              <div className="grid grid-cols-2 gap-4">
                <Field
                  id={`${id}-cuotas`}
                  label="Cuotas"
                  error={errors.fields.installments}
                >
                  <Input
                    id={`${id}-cuotas`}
                    type="number"
                    inputMode="numeric"
                    min={MIN_INSTALLMENTS}
                    max={MAX_INSTALLMENTS}
                    value={installments}
                    onChange={(e) => setInstallments(e.target.value)}
                    required
                    aria-invalid={!!errors.fields.installments || undefined}
                    aria-describedby={
                      errors.fields.installments ? `${id}-cuotas-e` : undefined
                    }
                  />
                </Field>
                <Field
                  id={`${id}-recargo`}
                  label="Recargo (%)"
                  error={errors.fields.surcharge}
                >
                  <Input
                    id={`${id}-recargo`}
                    inputMode="decimal"
                    placeholder="0"
                    value={surcharge}
                    onChange={(e) => setSurcharge(e.target.value)}
                    aria-invalid={!!errors.fields.surcharge || undefined}
                    aria-describedby={
                      errors.fields.surcharge
                        ? `${id}-recargo-e`
                        : `${id}-recargo-ayuda`
                    }
                  />
                </Field>
              </div>
              {errors.fields.surcharge ? null : (
                <FieldHint id={`${id}-recargo-ayuda`} className="-mt-3">
                  Vacío o 0 es sin interés.
                </FieldHint>
              )}
            </FormSection>

            <FormSection title="Cuándo se ve">
              <div className="grid grid-cols-2 gap-4">
                <Field
                  id={`${id}-desde`}
                  label="Desde"
                  error={errors.fields.startsOn}
                >
                  <Input
                    id={`${id}-desde`}
                    type="date"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                    required
                    aria-invalid={!!errors.fields.startsOn || undefined}
                    aria-describedby={
                      errors.fields.startsOn ? `${id}-desde-e` : undefined
                    }
                  />
                </Field>
                <Field
                  id={`${id}-hasta`}
                  label="Hasta"
                  optional
                  error={errors.fields.endsOn}
                >
                  <Input
                    id={`${id}-hasta`}
                    type="date"
                    value={to}
                    min={from || undefined}
                    onChange={(e) => setTo(e.target.value)}
                    aria-invalid={!!errors.fields.endsOn || undefined}
                    aria-describedby={
                      errors.fields.endsOn
                        ? `${id}-hasta-e`
                        : `${id}-hasta-ayuda`
                    }
                  />
                </Field>
              </div>
              {errors.fields.endsOn ? null : (
                <FieldHint id={`${id}-hasta-ayuda`} className="-mt-3">
                  Las dos fechas cuentan. Sin fecha de fin, no vence.
                </FieldHint>
              )}

              <Field
                id={`${id}-minimo`}
                label="Monto mínimo"
                optional
                error={errors.fields.minAmount}
              >
                <Input
                  id={`${id}-minimo`}
                  inputMode="decimal"
                  value={minimum}
                  onChange={(e) => setMinimum(e.target.value)}
                  aria-invalid={!!errors.fields.minAmount || undefined}
                  aria-describedby={
                    errors.fields.minAmount
                      ? `${id}-minimo-e`
                      : `${id}-minimo-ayuda`
                  }
                />
                {errors.fields.minAmount ? null : (
                  <FieldHint id={`${id}-minimo-ayuda`}>
                    Sobre el precio con descuento. Por debajo, no se muestra.
                  </FieldHint>
                )}
              </Field>
            </FormSection>

            {previewData ? (
              <FormSection title="Así se ve en la ficha">
                <div className="flex flex-col gap-2 rounded-panel-card bg-surface-sunken p-3">
                  <p className="text-caption text-ink-secondary">
                    En un producto de {formatMoney(previewData.price)}
                  </p>
                  <p className="flex items-start gap-2 text-body-sm text-ink-secondary">
                    <CreditCard
                      aria-hidden
                      className={cn(
                        "mt-[3px] size-4 shrink-0",
                        previewData.interestFree ? "text-success" : null,
                      )}
                    />
                    <span>
                      {previewData.interestFree ? "Mismo precio en " : null}
                      <strong className="font-semibold text-ink tabular-nums">
                        {previewData.installments} cuotas de{" "}
                        {formatMoney(previewData.installment)}
                      </strong>{" "}
                      con{" "}
                      {promotionSource({
                        methodName: method.name,
                        plan: plan.trim() || null,
                      })}
                    </span>
                  </p>
                </div>
              </FormSection>
            ) : null}
          </FormSections>

          <FieldError className="mt-5">{errors.general}</FieldError>
        </SheetBody>

        <SheetFooter>
          <Button type="button" variant="secondary" onClick={onBack}>
            Volver
          </Button>
          <Button type="submit" variant="brand" loading={submitting}>
            {promotion ? "Guardar" : "Crear"}
          </Button>
        </SheetFooter>
      </SheetForm>
    </>
  );
}

function Field({
  id,
  label,
  optional = false,
  error,
  children,
}: {
  id: string;
  label: string;
  optional?: boolean;
  error: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>
        {label}
        {optional ? (
          <>
            {" "}
            <span className="font-normal text-ink-secondary">(opcional)</span>
          </>
        ) : null}
      </Label>
      {children}
      {error ? <FieldError id={`${id}-e`}>{error}</FieldError> : null}
    </div>
  );
}

/**
 * La cuota de ejemplo, con la misma cuenta que la ficha (`installment`): sobre el
 * mínimo si lo hay, si no sobre un precio redondo. `null` mientras lo escrito
 * no es un número.
 */
function preview(installments: string, surcharge: string, minimum: string) {
  const n = Number.parseInt(installments, 10);
  if (!Number.isInteger(n) || n < MIN_INSTALLMENTS || n > MAX_INSTALLMENTS) {
    return null;
  }
  const pct = surcharge.replace("%", "").trim().replace(",", ".") || "0";
  if (!isMoney(pct)) return null;
  const minimumAsAmount =
    minimum.trim() === "" ? null : normalizeAmount(minimum);
  const price =
    minimumAsAmount && isMoney(minimumAsAmount)
      ? money(minimumAsAmount)
      : SAMPLE_PRICE;
  try {
    return {
      price,
      installments: n,
      installment: installment(price, money(pct), n),
      interestFree: isZero(pct),
    };
  } catch {
    return null;
  }
}
