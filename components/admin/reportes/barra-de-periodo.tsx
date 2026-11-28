"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { RangoDeFechas } from "@/components/admin/filtros";
import { SolapasDelPanel } from "@/components/admin/solapas";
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
      <SolapasDelPanel
        etiqueta="Período"
        variante="segmentado"
        solapas={PRESETS.map((a) => ({
          href: periodUrl({ preset: a.value, ranking: periodo.ranking }),
          etiqueta: a.label,
          activa: periodo.preset === a.value,
        }))}
      />

      <RangoDeFechas
        desde={periodo.from}
        hasta={periodo.to}
        alCambiar={(cambio) => {
          // Un campo vaciado no cambia el período: volver a «este mes» sin
          // pedirlo sería peor que no hacer nada.
          const desde = "desde" in cambio ? cambio.desde : periodo.from;
          const hasta = "hasta" in cambio ? cambio.hasta : periodo.to;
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
