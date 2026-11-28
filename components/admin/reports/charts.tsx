"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  XAxis,
  YAxis,
} from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  formatMoney,
  formatMoneyShort,
  toChartNumber,
  type Money,
} from "@/lib/money";
import type { SalesPoint } from "@/modules/reports/queries";

/**
 * Colores y reglas: DR §6.16. Los montos se pasan a número solo para dibujar
 * (`toChartNumber`); el número que se lee sale siempre de `formatMoney`.
 */

const BAR = "var(--ink-secondary)";
const HIGHLIGHTED_BAR = "var(--ink)";

const DAY = new Intl.DateTimeFormat("es-AR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
const MONTH = new Intl.DateTimeFormat("es-AR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const SHORT_MONTH = new Intl.DateTimeFormat("es-AR", {
  month: "short",
  timeZone: "UTC",
});

function toDate(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

const salesConfig = {
  vendido: { label: "Vendido", color: BAR },
} satisfies ChartConfig;

type SalesColumn = {
  fecha: string;
  /** `null` en los días que todavía no llegaron: sin columna, ni en cero. */
  vendido: number | null;
  amount: Money;
  orders: number;
};

export function SalesChart({
  points,
  grouping,
  to,
  label,
  className,
}: {
  points: SalesPoint[];
  grouping: "dia" | "mes";
  /** El último día con datos; los posteriores van sin columna. */
  to?: string;
  label: string;
  className?: string;
}) {
  const data: SalesColumn[] = points.map((p) => ({
    fecha: p.date,
    vendido: to && p.date > to ? null : toChartNumber(p.sold),
    amount: p.sold,
    orders: p.orders,
  }));

  return (
    <figure className="flex flex-col gap-2">
      <ChartContainer
        config={salesConfig}
        className={className ?? "aspect-auto h-56 w-full"}
        aria-hidden
      >
        {/* Sin la capa de teclado de Recharts: con `aria-hidden`, su parada
            de foco no lleva a nada. */}
        <BarChart
          accessibilityLayer={false}
          data={data}
          margin={{ top: 8, right: 0, left: 0, bottom: 0 }}
        >
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="fecha"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={8}
            tickFormatter={(f: string) =>
              grouping === "dia"
                ? String(toDate(f).getUTCDate())
                : SHORT_MONTH.format(toDate(f))
            }
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={64}
            tickCount={4}
            tickFormatter={(v: number) =>
              v === 0 ? "$ 0" : formatMoneyShort(v)
            }
          />
          <ChartTooltip
            cursor={{ fill: "var(--surface-sunken)" }}
            content={
              <ChartTooltipContent
                hideIndicator
                labelFormatter={(_, payload) => {
                  const f = payload?.[0]?.payload?.fecha as string | undefined;
                  if (!f) return null;
                  const text =
                    grouping === "dia"
                      ? DAY.format(toDate(f))
                      : MONTH.format(toDate(f));
                  return text.charAt(0).toUpperCase() + text.slice(1);
                }}
                formatter={(_, __, item) => {
                  const p = item.payload as SalesColumn;
                  return (
                    <div className="flex w-full flex-col gap-0.5">
                      <span className="font-medium text-ink tabular-nums">
                        {formatMoney(p.amount)}
                      </span>
                      <span className="text-ink-secondary">
                        {p.orders === 1
                          ? "1 orden finalizada"
                          : `${p.orders} órdenes finalizadas`}
                      </span>
                    </div>
                  );
                }}
              />
            }
          />
          <Bar
            dataKey="vendido"
            fill="var(--color-vendido)"
            radius={[4, 4, 0, 0]}
            maxBarSize={28}
            activeBar={{ fill: HIGHLIGHTED_BAR }}
          />
        </BarChart>
      </ChartContainer>

      {/* La tabla para lectores de pantalla. */}
      <figcaption className="sr-only">
        <table>
          <caption>{label}</caption>
          <tbody>
            {data
              .filter((d) => d.vendido !== null)
              .map((d) => (
                <tr key={d.fecha}>
                  <th scope="row">
                    {grouping === "dia"
                      ? DAY.format(toDate(d.fecha))
                      : MONTH.format(toDate(d.fecha))}
                  </th>
                  <td>{formatMoney(d.amount)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </figcaption>
    </figure>
  );
}

export type RankingBar = {
  id: string;
  nombre: string;
  valor: Money | number;
  /** Lo que se escribe al final de la barra. */
  etiqueta: string;
};

const rankingConfig = {
  valor: { label: "Vendido", color: BAR },
} satisfies ChartConfig;

const NAME_LENGTH = 18;

function crop(name: string): string {
  return name.length > NAME_LENGTH
    ? `${name.slice(0, NAME_LENGTH - 1).trimEnd()}…`
    : name;
}

/** En un renglón: Recharts parte en varios el texto del eje que no entra. */
function SideName({
  x,
  y,
  payload,
}: {
  x?: number;
  y?: number;
  payload?: { value: string };
}) {
  const name = payload?.value ?? "";
  return (
    <text
      x={x}
      y={y}
      dy={4}
      textAnchor="end"
      className="fill-ink-secondary text-caption"
    >
      <title>{name}</title>
      {crop(name)}
    </text>
  );
}

export function RankingChart({
  bars,
  measure,
}: {
  bars: RankingBar[];
  measure: "monto" | "unidades";
}) {
  const data = bars.map((b) => ({
    ...b,
    alto: typeof b.valor === "number" ? b.valor : toChartNumber(b.valor),
  }));

  return (
    <ChartContainer
      config={rankingConfig}
      className="aspect-auto w-full"
      style={{ height: data.length * 36 + 8 }}
      aria-hidden
    >
      <BarChart
        accessibilityLayer={false}
        data={data}
        layout="vertical"
        margin={{ top: 0, right: 112, left: 0, bottom: 0 }}
        barCategoryGap={6}
      >
        <XAxis type="number" dataKey="alto" hide />
        <YAxis
          type="category"
          dataKey="nombre"
          tickLine={false}
          axisLine={false}
          width={136}
          tick={<SideName />}
          interval={0}
        />
        <ChartTooltip
          cursor={{ fill: "var(--surface-sunken)" }}
          content={
            <ChartTooltipContent
              hideIndicator
              labelFormatter={(_, payload) =>
                (payload?.[0]?.payload?.nombre as string | undefined) ?? null
              }
              formatter={(_, __, item) => (
                <span className="font-medium text-ink tabular-nums">
                  {(item.payload as RankingBar).etiqueta}
                </span>
              )}
            />
          }
        />
        <Bar
          dataKey="alto"
          fill="var(--color-valor)"
          radius={4}
          maxBarSize={24}
          activeBar={{ fill: HIGHLIGHTED_BAR }}
          minPointSize={measure === "unidades" ? 2 : 0}
        >
          <LabelList
            dataKey="etiqueta"
            position="right"
            offset={8}
            className="fill-ink tabular-nums"
          />
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}

const WEB = "var(--ink)";
const MANUAL = "var(--ink-tertiary)";

const originConfig = {
  web: { label: "Web", color: WEB },
  manual: { label: "Manual", color: MANUAL },
} satisfies ChartConfig;

/**
 * Lo vendido por la web contra lo cargado a mano. Un período con devoluciones
 * puede dar negativo: se dibuja en cero y el número real va escrito igual.
 */
export function WebAndManualBar({
  web,
  manual,
}: {
  web: Money;
  manual: Money;
}) {
  const data = [
    {
      fila: "origen",
      web: Math.max(0, toChartNumber(web)),
      manual: Math.max(0, toChartNumber(manual)),
    },
  ];

  return (
    <ChartContainer
      config={originConfig}
      className="aspect-auto h-10 w-full"
      aria-hidden
    >
      <BarChart
        accessibilityLayer={false}
        data={data}
        layout="vertical"
        margin={{ top: 0, right: 0, left: 0, bottom: 0 }}
        stackOffset="expand"
      >
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="fila" hide />
        <Bar
          dataKey="web"
          stackId="a"
          fill="var(--color-web)"
          radius={[4, 0, 0, 4]}
        >
          {/* Separa las dos partes. */}
          <Cell stroke="var(--surface)" strokeWidth={2} />
        </Bar>
        <Bar
          dataKey="manual"
          stackId="a"
          fill="var(--color-manual)"
          radius={[0, 4, 4, 0]}
        >
          <Cell stroke="var(--surface)" strokeWidth={2} />
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}

export const ORIGIN_COLOR = { web: WEB, manual: MANUAL } as const;
