"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";

import { SaveFooter, SectionCard } from "@/components/admin/card";
import {
  OptionalLabel,
  TextAreaField,
  TextField,
} from "@/components/admin/form";
import { useLeaveWarning } from "@/components/admin/leave-warning";
import { SaveStatus } from "@/components/admin/save-status";
import { Button } from "@/components/ui/button";
import { notify } from "@/components/ui/notice";
import { ServerError, useClearServerError } from "@/components/ui/server-error";
import { formatCuit } from "@/lib/cuit";
import { applyServerErrors } from "@/lib/form";
import { saveSellerDetails } from "@/modules/settings/actions";
import {
  sellerDetailsInput,
  type SellerDetails,
} from "@/modules/settings/schemas";

type FormValues = z.input<typeof sellerDetailsInput>;

/** Quién vende (RF-29): lo que muestra el atajo y el pie. */
export function SellerForm({
  rowExists,
  details,
}: {
  /** Sin fila no hay dónde guardar: primero va Configuración. */
  rowExists: boolean;
  details: Partial<SellerDetails>;
}) {
  const [submitting, startTransition] = useTransition();
  const [justSaved, setJustSaved] = useState(false);
  const form = useForm<FormValues, unknown, SellerDetails>({
    resolver: zodResolver(sellerDetailsInput),
    defaultValues: formValues(details),
  });
  useClearServerError(form);
  const dirty = form.formState.isDirty;
  useLeaveWarning(dirty && !submitting);

  // Manda lo escrito: el servidor lo vuelve a transformar.
  const submit = form.handleSubmit(() => {
    setJustSaved(false);
    startTransition(async () => {
      const result = await saveSellerDetails(form.getValues());

      if (!result.ok) {
        applyServerErrors(form.setError, result);
        return;
      }

      // Lo guardado y no lo escrito: el CUIT con guiones y Data Fiscal como
      // enlace confirman que se entendió.
      form.reset(formValues(result.data));
      setJustSaved(true);
      notify("Guardaste quién vende. Ya se ve así en la tienda.");
    });
  });

  return (
    <form onSubmit={submit} noValidate className="min-w-0">
      <SectionCard
        id="quien-vende"
        title="Quién vende"
        hint="Se muestra donde escribas [quien-vende] en una línea del texto."
      >
        {rowExists ? null : (
          <p className="rounded-panel-control bg-warning-tint p-3 text-body-sm text-ink">
            Primero guardá{" "}
            <Link
              href="/admin/configuracion"
              className="font-medium text-ink underline underline-offset-4"
            >
              Configuración
            </Link>
            : ahí se crean los datos del sitio.
          </p>
        )}

        <fieldset disabled={!rowExists} className="flex min-w-0 flex-col gap-4">
          <TextField
            control={form.control}
            name="sellerName"
            label="Razón social o nombre"
            autoComplete="off"
          />
          <TextField
            control={form.control}
            name="sellerTaxId"
            label="CUIT"
            inputMode="numeric"
            autoComplete="off"
            placeholder="20-12345678-6"
            className="tabular-nums sm:max-w-48"
          />
          <TextField
            control={form.control}
            name="sellerAddress"
            label="Domicilio"
            hint="Sale solo en las páginas legales, no en el pie."
            autoComplete="off"
          />
          <TextAreaField
            control={form.control}
            name="dataFiscalUrl"
            label={<OptionalLabel>Data Fiscal</OptionalLabel>}
            hint="Pegá el código que te dio ARCA al completar el Formulario 960/D, o solo el enlace."
            rows={3}
            autoCapitalize="none"
            spellCheck={false}
          />
        </fieldset>

        <ServerError form={form} />

        <SaveFooter>
          <SaveStatus
            status={
              dirty ? "sin-guardar" : justSaved ? "actualizado" : "guardado"
            }
          />
          {/* Secundario: en la computadora comparte pantalla con el «Guardar» del texto. */}
          <Button
            type="submit"
            variant="secondary"
            loading={submitting}
            loadingLabel="Guardando"
            disabled={!rowExists || !dirty}
          >
            Guardar datos
          </Button>
        </SaveFooter>
      </SectionCard>
    </form>
  );
}

function formValues(details: Partial<SellerDetails>): FormValues {
  return {
    sellerName: details.sellerName ?? "",
    sellerTaxId: details.sellerTaxId ? formatCuit(details.sellerTaxId) : "",
    sellerAddress: details.sellerAddress ?? "",
    dataFiscalUrl: details.dataFiscalUrl ?? "",
  };
}
