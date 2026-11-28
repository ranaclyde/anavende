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
export function PromocionesDeMedioDePago({
  medio,
  alCerrar,
}: {
  medio: AdminPaymentMethod;
  alCerrar: () => void;
}) {
  /** `null` = la lista; `"nueva"` o una promoción = el formulario. */
  const [enFormulario, setEnFormulario] = useState<
    AdminPromotion | "nueva" | null
  >(null);

  return (
    <Sheet open onOpenChange={(v) => !v && alCerrar()}>
      <SheetContent>
        {enFormulario === null ? (
          <Lista
            medio={medio}
            alCrear={() => setEnFormulario("nueva")}
            alEditar={setEnFormulario}
            alCerrar={alCerrar}
          />
        ) : (
          // La `key` monta un formulario nuevo por promoción (ver
          // `EdicionDeMedioDePago`).
          <Formulario
            key={enFormulario === "nueva" ? "nueva" : enFormulario.id}
            medio={medio}
            promocion={enFormulario === "nueva" ? null : enFormulario}
            alVolver={() => setEnFormulario(null)}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function Lista({
  medio,
  alCrear,
  alEditar,
  alCerrar,
}: {
  medio: AdminPaymentMethod;
  alCrear: () => void;
  alEditar: (p: AdminPromotion) => void;
  alCerrar: () => void;
}) {
  const [enCurso, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [porBorrar, setPorBorrar] = useState<AdminPromotion | null>(null);

  const correr = (fn: () => Promise<{ ok: boolean; message?: string }>) => {
    setError(null);
    iniciar(async () => {
      const r = await fn();
      if (!r.ok) setError(r.message ?? null);
    });
  };

  const borrar = (p: AdminPromotion) => {
    setPorBorrar(null);
    correr(async () => {
      const r = await deletePromotion({ id: p.id });
      if (r.ok) avisar(`Borraste la promoción de ${p.installments} cuotas.`);
      return r;
    });
  };

  return (
    <>
      <SheetHeader>
        <SheetTitle>Cuotas con {medio.name}</SheetTitle>
        {/* RN-01 en la primera línea, como en el medio de pago. */}
        <SheetDescription>
          La ficha de cada producto las muestra debajo del precio mientras estén
          vigentes. No cambian el precio ni cobran nada.
        </SheetDescription>
      </SheetHeader>

      <SheetBody>
        {medio.isActive ? null : (
          <p className="mb-4 rounded-panel-control bg-warning-tint px-3 py-2 text-body-sm text-warning">
            {medio.name} está desactivado: sus promociones no se ven en la
            tienda hasta que lo actives.
          </p>
        )}

        {error === null ? null : (
          <p role="alert" className="mb-4 text-body-sm text-danger">
            {error}
          </p>
        )}

        {medio.promotions.length === 0 ? (
          <div className="flex flex-col items-start gap-3 rounded-panel-card border border-dashed border-border-strong p-4">
            <p className="text-body-sm text-ink-secondary">
              Todavía no cargaste ninguna. Una promoción como «3 cuotas sin
              interés en noviembre» se carga una vez y se apaga sola cuando
              vence.
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {medio.promotions.map((p) => (
              <li
                key={p.id}
                className="flex items-start justify-between gap-3 rounded-panel-card border border-border bg-surface p-3"
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-ink">{resumen(p)}</span>
                    <Estado promocion={p} />
                  </div>
                  <span className="text-caption text-ink-secondary">
                    {vigencia(p)}
                    {p.minAmount
                      ? ` · Desde ${formatMoney(p.minAmount)}`
                      : null}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  <Button
                    variant="tertiary"
                    size="icon"
                    disabled={enCurso}
                    onClick={() => alEditar(p)}
                    title="Editar"
                  >
                    <Pencil aria-hidden />
                    <span className="sr-only">Editar {resumen(p)}</span>
                  </Button>
                  <Button
                    variant="tertiary"
                    size="icon"
                    disabled={enCurso}
                    onClick={() =>
                      correr(() =>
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
                      {p.isActive ? "Desactivar" : "Activar"} {resumen(p)}
                    </span>
                  </Button>
                  <Button
                    variant="destructive-ghost"
                    size="icon"
                    disabled={enCurso}
                    onClick={() => setPorBorrar(p)}
                    title="Borrar"
                  >
                    <Trash2 aria-hidden />
                    <span className="sr-only">Borrar {resumen(p)}</span>
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </SheetBody>

      <SheetFooter>
        <Button type="button" variant="secondary" onClick={alCerrar}>
          Cerrar
        </Button>
        <Button type="button" variant="brand" onClick={alCrear}>
          <Plus aria-hidden />
          Nueva promoción
        </Button>
      </SheetFooter>

      <Dialog
        open={porBorrar !== null}
        onOpenChange={(abierto) => (abierto ? null : setPorBorrar(null))}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Borrar {porBorrar ? resumen(porBorrar).toLowerCase() : null}
            </DialogTitle>
            <DialogDescription>
              No hay vuelta atrás. Si solo querés cortarla antes de que venza,
              desactivala: queda guardada para la próxima vez.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setPorBorrar(null)}>
              Cancelar
            </Button>
            <Button
              variant="destructive-solid"
              onClick={() => porBorrar && borrar(porBorrar)}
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
function resumen(
  p: Pick<AdminPromotion, "plan" | "installments" | "surcharge">,
): string {
  const cuotas = isZero(p.surcharge)
    ? `${p.installments} cuotas sin interés`
    : `${p.installments} cuotas con ${toEditable(p.surcharge)} % de recargo`;
  return p.plan ? `${p.plan}: ${cuotas}` : cuotas;
}

function vigencia(p: AdminPromotion): string {
  return p.endsOn
    ? `Del ${shortDay(p.startsOn)} al ${shortDay(p.endsOn)}`
    : `Desde el ${shortDay(p.startsOn)}, sin fecha de fin`;
}

/** Si hoy se ve. Desactivada gana a la fecha: es lo que ella decidió. */
function Estado({ promocion: p }: { promocion: AdminPromotion }) {
  if (!p.isActive) return <Badge tone="neutral">Desactivada</Badge>;
  if (p.status === "vigente") return <Badge tone="success">Vigente</Badge>;
  if (p.status === "programada") return <Badge tone="info">Programada</Badge>;
  return <Badge tone="neutral">Vencida</Badge>;
}

type Campo =
  "plan" | "installments" | "surcharge" | "startsOn" | "endsOn" | "minAmount";

/** El precio de la vista previa cuando la promoción no pide mínimo. */
const PRECIO_DE_EJEMPLO = "100000.00";

function Formulario({
  medio,
  promocion,
  alVolver,
}: {
  medio: AdminPaymentMethod;
  promocion: AdminPromotion | null;
  alVolver: () => void;
}) {
  const id = useId();
  const [enviando, iniciar] = useTransition();
  const [errores, setErrores] = useState<FormErrors<Campo>>(NO_ERRORS);

  const [plan, setPlan] = useState(promocion?.plan ?? "");
  const [cuotas, setCuotas] = useState(String(promocion?.installments ?? 3));
  const [recargo, setRecargo] = useState(
    promocion && !isZero(promocion.surcharge)
      ? toEditable(promocion.surcharge)
      : "",
  );
  const [desde, setDesde] = useState(promocion?.startsOn ?? todayInArgentina());
  const [hasta, setHasta] = useState(promocion?.endsOn ?? "");
  const [minimo, setMinimo] = useState(
    promocion?.minAmount ? toEditable(promocion.minAmount) : "",
  );

  const enviar = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrores(NO_ERRORS);

    const campos = {
      plan,
      installments: Number.parseInt(cuotas, 10),
      surcharge: recargo,
      startsOn: desde,
      endsOn: hasta,
      minAmount: minimo,
    };

    iniciar(async () => {
      const r = promocion
        ? await editPromotion({ id: promocion.id, ...campos })
        : await createPromotion({ paymentMethodId: medio.id, ...campos });

      if (!r.ok) {
        setErrores(readErrors<Campo>(r));
        return;
      }

      avisar(
        promocion
          ? "Guardaste la promoción."
          : `Creaste la promoción de ${campos.installments} cuotas con ${medio.name}.`,
      );
      alVolver();
    });
  };

  const previa = vistaPrevia(cuotas, recargo, minimo);

  return (
    <>
      <SheetHeader>
        <SheetTitle>
          {promocion ? "Editar promoción" : "Nueva promoción"}
        </SheetTitle>
        <SheetDescription>Cuotas con {medio.name}.</SheetDescription>
      </SheetHeader>

      <SheetForm onSubmit={enviar} noValidate>
        <SheetBody>
          <FormSections>
            <FormSection title="Las cuotas">
              <Campo
                id={`${id}-plan`}
                etiqueta="Plan"
                opcional
                error={errores.fields.plan}
              >
                <Input
                  id={`${id}-plan`}
                  value={plan}
                  onChange={(e) => setPlan(e.target.value)}
                  maxLength={40}
                  autoFocus
                  aria-invalid={!!errores.fields.plan || undefined}
                  aria-describedby={
                    errores.fields.plan ? `${id}-plan-e` : `${id}-plan-ayuda`
                  }
                />
                {errores.fields.plan ? null : (
                  <FieldHint id={`${id}-plan-ayuda`}>
                    Como el Plan Z de NaranjaX.
                  </FieldHint>
                )}
              </Campo>

              <div className="grid grid-cols-2 gap-4">
                <Campo
                  id={`${id}-cuotas`}
                  etiqueta="Cuotas"
                  error={errores.fields.installments}
                >
                  <Input
                    id={`${id}-cuotas`}
                    type="number"
                    inputMode="numeric"
                    min={MIN_INSTALLMENTS}
                    max={MAX_INSTALLMENTS}
                    value={cuotas}
                    onChange={(e) => setCuotas(e.target.value)}
                    required
                    aria-invalid={!!errores.fields.installments || undefined}
                    aria-describedby={
                      errores.fields.installments ? `${id}-cuotas-e` : undefined
                    }
                  />
                </Campo>
                <Campo
                  id={`${id}-recargo`}
                  etiqueta="Recargo (%)"
                  error={errores.fields.surcharge}
                >
                  <Input
                    id={`${id}-recargo`}
                    inputMode="decimal"
                    placeholder="0"
                    value={recargo}
                    onChange={(e) => setRecargo(e.target.value)}
                    aria-invalid={!!errores.fields.surcharge || undefined}
                    aria-describedby={
                      errores.fields.surcharge
                        ? `${id}-recargo-e`
                        : `${id}-recargo-ayuda`
                    }
                  />
                </Campo>
              </div>
              {errores.fields.surcharge ? null : (
                <FieldHint id={`${id}-recargo-ayuda`} className="-mt-3">
                  Vacío o 0 es sin interés.
                </FieldHint>
              )}
            </FormSection>

            <FormSection title="Cuándo se ve">
              <div className="grid grid-cols-2 gap-4">
                <Campo
                  id={`${id}-desde`}
                  etiqueta="Desde"
                  error={errores.fields.startsOn}
                >
                  <Input
                    id={`${id}-desde`}
                    type="date"
                    value={desde}
                    onChange={(e) => setDesde(e.target.value)}
                    required
                    aria-invalid={!!errores.fields.startsOn || undefined}
                    aria-describedby={
                      errores.fields.startsOn ? `${id}-desde-e` : undefined
                    }
                  />
                </Campo>
                <Campo
                  id={`${id}-hasta`}
                  etiqueta="Hasta"
                  opcional
                  error={errores.fields.endsOn}
                >
                  <Input
                    id={`${id}-hasta`}
                    type="date"
                    value={hasta}
                    min={desde || undefined}
                    onChange={(e) => setHasta(e.target.value)}
                    aria-invalid={!!errores.fields.endsOn || undefined}
                    aria-describedby={
                      errores.fields.endsOn
                        ? `${id}-hasta-e`
                        : `${id}-hasta-ayuda`
                    }
                  />
                </Campo>
              </div>
              {errores.fields.endsOn ? null : (
                <FieldHint id={`${id}-hasta-ayuda`} className="-mt-3">
                  Las dos fechas cuentan. Sin fecha de fin, no vence.
                </FieldHint>
              )}

              <Campo
                id={`${id}-minimo`}
                etiqueta="Monto mínimo"
                opcional
                error={errores.fields.minAmount}
              >
                <Input
                  id={`${id}-minimo`}
                  inputMode="decimal"
                  value={minimo}
                  onChange={(e) => setMinimo(e.target.value)}
                  aria-invalid={!!errores.fields.minAmount || undefined}
                  aria-describedby={
                    errores.fields.minAmount
                      ? `${id}-minimo-e`
                      : `${id}-minimo-ayuda`
                  }
                />
                {errores.fields.minAmount ? null : (
                  <FieldHint id={`${id}-minimo-ayuda`}>
                    Sobre el precio con descuento. Por debajo, no se muestra.
                  </FieldHint>
                )}
              </Campo>
            </FormSection>

            {previa ? (
              <FormSection title="Así se ve en la ficha">
                <div className="flex flex-col gap-2 rounded-panel-card bg-surface-sunken p-3">
                  <p className="text-caption text-ink-secondary">
                    En un producto de {formatMoney(previa.precio)}
                  </p>
                  <p className="flex items-start gap-2 text-body-sm text-ink-secondary">
                    <CreditCard
                      aria-hidden
                      className={cn(
                        "mt-[3px] size-4 shrink-0",
                        previa.sinRecargo ? "text-success" : null,
                      )}
                    />
                    <span>
                      {previa.sinRecargo ? "Mismo precio en " : null}
                      <strong className="font-semibold text-ink tabular-nums">
                        {previa.cuotas} cuotas de {formatMoney(previa.cuota)}
                      </strong>{" "}
                      con{" "}
                      {promotionSource({
                        methodName: medio.name,
                        plan: plan.trim() || null,
                      })}
                    </span>
                  </p>
                </div>
              </FormSection>
            ) : null}
          </FormSections>

          <FieldError className="mt-5">{errores.general}</FieldError>
        </SheetBody>

        <SheetFooter>
          <Button type="button" variant="secondary" onClick={alVolver}>
            Volver
          </Button>
          <Button type="submit" variant="brand" loading={enviando}>
            {promocion ? "Guardar" : "Crear"}
          </Button>
        </SheetFooter>
      </SheetForm>
    </>
  );
}

function Campo({
  id,
  etiqueta,
  opcional = false,
  error,
  children,
}: {
  id: string;
  etiqueta: string;
  opcional?: boolean;
  error: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>
        {etiqueta}
        {opcional ? (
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
function vistaPrevia(cuotas: string, recargo: string, minimo: string) {
  const n = Number.parseInt(cuotas, 10);
  if (!Number.isInteger(n) || n < MIN_INSTALLMENTS || n > MAX_INSTALLMENTS) {
    return null;
  }
  const pct = recargo.replace("%", "").trim().replace(",", ".") || "0";
  if (!isMoney(pct)) return null;
  const minimoComoMonto = minimo.trim() === "" ? null : normalizeAmount(minimo);
  const precio =
    minimoComoMonto && isMoney(minimoComoMonto)
      ? money(minimoComoMonto)
      : PRECIO_DE_EJEMPLO;
  try {
    return {
      precio,
      cuotas: n,
      cuota: installment(precio, money(pct), n),
      sinRecargo: isZero(pct),
    };
  } catch {
    return null;
  }
}
