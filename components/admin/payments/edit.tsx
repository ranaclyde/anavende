"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { LOGO } from "@/components/admin/catalog/copy";
import {
  LOGO_UNTOUCHED,
  LogoSelector,
  type LogoAction,
} from "@/components/admin/logo/selector";
import { FormSection, FormSections } from "@/components/admin/form";
import { notify } from "@/components/ui/notice";
import { Button } from "@/components/ui/button";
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
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { FieldHint, Label } from "@/components/ui/label";
import { readErrors, NO_ERRORS, type FormErrors } from "@/lib/form";
import { uploadImage } from "@/modules/media/client";
import {
  createPaymentMethod,
  editPaymentMethod,
  removePaymentMethodLogo,
} from "@/modules/settings/actions";
import type { AdminPaymentMethod } from "@/modules/settings/queries";

type Field = "name" | "description";

/** Lo mismo que el logo de marca, por el Route Handler (TS §9.1). */
async function uploadLogo(id: string, file: File): Promise<string | null> {
  const r = await uploadImage(
    { destino: "medio-de-pago", paymentMethodId: id },
    file,
  );
  return r.ok ? null : r.message;
}

/**
 * Alta y edición de un medio de pago, en un drawer — RF-19, DR §6.14.3. No hay
 * campo de orden: se agrega al final y se mueve desde el listado.
 *
 * Se monta al abrirse y se desmonta al cerrar, y por eso el estado arranca de
 * las props sin efecto que lo reponga. Limpiarlo al abrir no alcanza: el
 * cierre ocurre dentro de una transición que todavía revalida, y reabrir ahí
 * arrancaba con lo escrito la vez anterior.
 */
export function PaymentMethodEdit({
  method,
  open,
  onClose,
}: {
  /** `null` = alta. */
  method: AdminPaymentMethod | null;
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const baseId = useId();
  const [submitting, startTransition] = useTransition();
  const [errors, setErrors] = useState<FormErrors<Field>>(NO_ERRORS);
  const [name, setName] = useState(method?.name ?? "");
  const [description, setDescription] = useState(method?.description ?? "");
  const [logo, setLogo] = useState<LogoAction>(LOGO_UNTOUCHED);
  const [logoError, setLogoError] = useState<string | null>(null);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrors(NO_ERRORS);

    startTransition(async () => {
      const result = method
        ? await editPaymentMethod({
            id: method.id,
            name,
            description,
          })
        : await createPaymentMethod({ name, description });

      if (!result.ok) {
        setErrors(readErrors<Field>(result));
        return;
      }

      if (logo.kind !== "mantener") {
        const id = method?.id ?? result.data.id;

        if (logo.kind === "reemplazar") {
          const failure = await uploadLogo(id, logo.file);
          if (!failure) {
            // Un `fetch`, a diferencia de una Server Action, no trae la vista
            // nueva: sin esto el listado sigue mostrando la fila sin el logo.
            router.refresh();
          }
          if (failure) {
            // El medio de pago ya se guardó: queda abierto con el error del logo.
            setLogoError(
              method
                ? failure
                : `${LOGO.failedAfterCreate("El medio de pago", "Editalo")} (${failure})`,
            );
            return;
          }
        } else {
          const r = await removePaymentMethodLogo({ id });
          if (!r.ok) {
            setLogoError(r.message);
            return;
          }
        }
      }

      notify(
        method
          ? `Guardaste «${name.trim()}».`
          : `Creaste el medio de pago «${name.trim()}».`,
      );
      onClose();
    });
  };

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>
            {method ? "Editar medio de pago" : "Nuevo medio de pago"}
          </SheetTitle>
          {/* RN-01 dicho en la primera línea: nada de esto cobra. */}
          <SheetDescription>
            Se muestra en la tienda para que el comprador sepa cómo puede pagar.
            No cobra nada: el pago se coordina por WhatsApp.
          </SheetDescription>
        </SheetHeader>

        <SheetForm onSubmit={submit} noValidate>
          <SheetBody>
            <FormSections>
              <FormSection>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`${baseId}-name`}>Nombre</Label>
                  <Input
                    id={`${baseId}-name`}
                    name="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoFocus
                    required
                    maxLength={60}
                    aria-invalid={!!errors.fields.name || undefined}
                    aria-describedby={
                      errors.fields.name ? `${baseId}-e-name` : undefined
                    }
                  />
                  <FieldError id={`${baseId}-e-name`}>
                    {errors.fields.name}
                  </FieldError>
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`${baseId}-desc`}>
                    Descripción{" "}
                    <span className="font-normal text-ink-secondary">
                      (opcional)
                    </span>
                  </Label>
                  <Input
                    id={`${baseId}-desc`}
                    name="description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    maxLength={120}
                    aria-invalid={!!errors.fields.description || undefined}
                    aria-describedby={
                      errors.fields.description
                        ? `${baseId}-e-desc`
                        : `${baseId}-ayuda-desc`
                    }
                  />
                  {errors.fields.description ? (
                    <FieldError id={`${baseId}-e-desc`}>
                      {errors.fields.description}
                    </FieldError>
                  ) : (
                    <FieldHint id={`${baseId}-ayuda-desc`}>
                      Una línea corta, como «10% off transfiriendo».
                    </FieldHint>
                  )}
                </div>

                <LogoSelector
                  id={`${baseId}-logo`}
                  saved={method?.logoUrl ?? null}
                  logo={logo}
                  onChange={setLogo}
                  error={logoError}
                  onError={setLogoError}
                  disabled={submitting}
                />
              </FormSection>
            </FormSections>

            <FieldError className="mt-5">{errors.general}</FieldError>
          </SheetBody>

          <SheetFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="brand"
              loading={submitting}
              loadingLabel={
                logo.kind === "reemplazar" ? LOGO.uploading : "Guardando"
              }
            >
              {method ? "Guardar" : "Crear"}
            </Button>
          </SheetFooter>
        </SheetForm>
      </SheetContent>
    </Sheet>
  );
}
