"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { DateRange } from "@/components/admin/filters";
import { AdminTabs } from "@/components/admin/tabs";
import {
  PRESETS,
  periodUrl,
  type ReportPeriod,
} from "@/modules/reports/period";

/**
 * «Personalizado» (RF-28) no es un atajo más: es tocar las fechas, que están
 * siempre a la vista y dicen el rango de cualquier atajo.
 */
export function PeriodBar({ period }: { period: ReportPeriod }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <div
      className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
      aria-busy={isPending || undefined}
    >
      <AdminTabs
        label="Período"
        variant="segmentado"
        tabs={PRESETS.map((a) => ({
          href: periodUrl({ preset: a.value, ranking: period.ranking }),
          label: a.label,
          isActive: period.preset === a.value,
        }))}
      />

      <DateRange
        from={period.from}
        to={period.to}
        onChange={(change) => {
          // Un campo vaciado no cambia el período: volver a «este mes» sin
          // pedirlo sería peor que no hacer nada.
          const from = "from" in change ? change.from : period.from;
          const to = "to" in change ? change.to : period.to;
          if (!from || !to) return;
          startTransition(() =>
            router.push(periodUrl({ from, to, ranking: period.ranking })),
          );
        }}
      />
    </div>
  );
}
