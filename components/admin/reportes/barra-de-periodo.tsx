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
export function BarraDePeriodo({ periodo }: { periodo: ReportPeriod }) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();

  return (
    <div
      className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
      aria-busy={pendiente || undefined}
    >
      <AdminTabs
        label="Período"
        variant="segmentado"
        tabs={PRESETS.map((a) => ({
          href: periodUrl({ preset: a.value, ranking: periodo.ranking }),
          label: a.label,
          isActive: periodo.preset === a.value,
        }))}
      />

      <DateRange
        from={periodo.from}
        to={periodo.to}
        onChange={(cambio) => {
          // Un campo vaciado no cambia el período: volver a «este mes» sin
          // pedirlo sería peor que no hacer nada.
          const desde = "from" in cambio ? cambio.from : periodo.from;
          const hasta = "to" in cambio ? cambio.to : periodo.to;
          if (!desde || !hasta) return;
          iniciar(() =>
            router.push(
              periodUrl({ from: desde, to: hasta, ranking: periodo.ranking }),
            ),
          );
        }}
      />
    </div>
  );
}
