"use client";

import Image from "next/image";
import { useState } from "react";
import { CreditCard } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TOUCH_AREA, cn } from "@/lib/utils";

/** Una promoción, ya formateada en el servidor. */
export type InstallmentOption = {
  id: string;
  /** «NaranjaX» o «Plan Z de NaranjaX». */
  source: string;
  logoUrl: string | null;
  installments: number;
  /** «$ 26.666,67». */
  installment: string;
  interestFree: boolean;
};

/**
 * Los montos llegan formateados para que no viaje `decimal.js` al navegador.
 */
export function OtherInstallmentOptions({
  options,
}: {
  options: InstallmentOption[];
}) {
  const [open, setOpen] = useState(false);
  const interestFree = options.filter((o) => o.interestFree);
  const withSurcharge = options.filter((o) => !o.interestFree);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "relative w-fit cursor-pointer rounded-pill text-left font-medium text-brand",
          "underline underline-offset-4 hover:text-brand-hover",
          TOUCH_AREA,
        )}
      >
        Ver otras opciones
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cuotas para este producto</DialogTitle>
            {/* RN-01: la web no cobra. */}
            <DialogDescription>
              Las elegís cuando coordinamos el pago por WhatsApp.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-6">
            {interestFree.length ? (
              <InstallmentGroup title="Mismo precio" options={interestFree} />
            ) : null}
            {withSurcharge.length ? (
              <InstallmentGroup title="Con recargo" options={withSurcharge} />
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function InstallmentGroup({
  title,
  options,
}: {
  title: string;
  options: InstallmentOption[];
}) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-body-sm font-semibold text-ink">{title}</h3>
      <ul className="flex flex-col divide-y divide-border">
        {options.map((o) => (
          <li key={o.id} className="flex items-center gap-3 py-2.5">
            {/* Chip claro: los logos vienen sobre transparente y no se repintan. */}
            <span className="relative grid h-8 w-14 shrink-0 place-items-center overflow-hidden rounded-[6px] border border-border bg-logo-chip">
              {o.logoUrl ? (
                <Image
                  src={o.logoUrl}
                  alt=""
                  width={112}
                  height={64}
                  className="absolute inset-0 size-full object-contain p-[3px]"
                />
              ) : (
                <CreditCard aria-hidden className="size-4 text-logo-chip-ink" />
              )}
            </span>
            <span className="flex min-w-0 flex-col">
              <span
                className={cn(
                  "text-body-sm font-semibold tabular-nums",
                  o.interestFree ? "text-success" : "text-ink",
                )}
              >
                {o.installments} cuotas de {o.installment}
              </span>
              <span className="text-caption text-ink-secondary">
                con {o.source}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
