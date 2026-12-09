import { ArrowDown, ArrowUp, ChartColumn, Download, Minus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { AdminHeader } from "@/components/admin/header";
import { PeriodBar } from "@/components/admin/reports/period-bar";
import {
  WebAndManualBar,
  ORIGIN_COLOR,
  RankingChart,
  SalesChart,
} from "@/components/admin/reports/charts";
import { AdminTabs } from "@/components/admin/tabs";
import { SectionCard } from "@/components/admin/card";
import { AdminEmpty } from "@/components/admin/empty";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  add,
  formatMoney,
  isZero,
  percentOf,
  percentChange,
  type Money,
} from "@/lib/money";
import { cn } from "@/lib/utils";
import {
  RANKINGS,
  readPeriod,
  urlWithRanking,
  exportUrl,
  type SearchParamsRecord,
  type ReportPeriod,
  type DateRange,
} from "@/modules/reports/period";
import {
  bestSellers,
  periodTotals,
  groupedSales,
  salesOverTime,
  webVersusManual,
  type GroupedRow,
  type ByOrigin,
  type SoldProduct,
  type Totals,
} from "@/modules/reports/queries";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Reportes" };

/**
 * Reportes de ventas (RF-28, TS §15). Lo vendido es lo finalizado menos lo
 * devuelto, la misma definición que «Vendido en …» en el inicio del panel. Cada
 * gráfico lleva su tabla, que es lo que lee un lector de pantalla.
 */
export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  await requireAdmin();

  const period = readPeriod(await searchParams);

  const [
    totals,
    previousTotals,
    series,
    products,
    categories,
    brands,
    origins,
  ] = await Promise.all([
    periodTotals(period),
    periodTotals(period.previous),
    salesOverTime(period, period.grouping),
    bestSellers(period, period.ranking),
    groupedSales(period, "categoria"),
    groupedSales(period, "marca"),
    webVersusManual(period),
  ]);

  const hasSales = totals.orders > 0 || !isZero(totals.returned);

  return (
    // Dos anchos (DESIGN.md, «Layout»). Consulta de contenedor para que
    // contraer el menú también cuente.
    <div className="@container">
      <div className="flex max-w-admin-form flex-col gap-4 @min-[1100px]:max-w-none">
        <AdminHeader
          title="Reportes"
          subtitle="Lo vendido en el período: órdenes finalizadas, menos lo devuelto."
          actions={
            // Un `<a>` y no un `Link`: es un archivo, y el enrutador del
            // cliente intentaría pintarlo.
            <Button asChild variant="secondary">
              <a href={exportUrl(period)} download>
                <Download aria-hidden />
                Exportar a Excel
              </a>
            </Button>
          }
        />

        <PeriodBar period={period} />

        <TotalsSection
          period={period}
          totals={totals}
          previousTotals={previousTotals}
        />

        {hasSales ? (
          // Columnas de CSS y no grilla: cada sección cae donde haya lugar
          // según su alto real, y el orden del DOM sigue al de lectura.
          <div className="@min-[1100px]:columns-2 @min-[1100px]:gap-4 [&>*]:mb-4 [&>*]:break-inside-avoid [&>*:last-child]:mb-0">
            <SectionCard
              id="en-el-tiempo"
              title={
                period.grouping === "dia" ? "Ventas por día" : "Ventas por mes"
              }
            >
              <SalesChart
                points={series}
                grouping={period.grouping}
                label={
                  period.grouping === "dia"
                    ? "Lo vendido cada día del período"
                    : "Lo vendido cada mes del período"
                }
              />
            </SectionCard>

            {/* Acá y no al final: es chica y al fondo se perdía. */}
            <WebAndManual origins={origins} />

            <BestSellersSection period={period} products={products} />

            <GroupedSection
              id="por-categoria"
              title="Por categoría"
              column="Categoría"
              rows={categories}
            />
            <GroupedSection
              id="por-marca"
              title="Por marca"
              column="Marca"
              rows={brands}
            />
          </div>
        ) : (
          <AdminEmpty
            icon={ChartColumn}
            title="No hubo ventas en este período"
            action={
              <Button asChild variant="secondary" size="sm">
                <Link href="/admin/ordenes">Ver las órdenes activas</Link>
              </Button>
            }
          >
            Una orden cuenta como venta el día en que se finaliza. Probá con
            otro período, o mirá las órdenes activas que todavía falta entregar.
          </AdminEmpty>
        )}
      </div>
    </div>
  );
}

const DAYS = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** «1–15 de octubre de 2026», o un solo día si empieza y termina igual. */
function rangeName({ from, to }: DateRange): string {
  const a = new Date(`${from}T00:00:00Z`);
  const b = new Date(`${to}T00:00:00Z`);
  return from === to ? DAYS.format(a) : DAYS.formatRange(a, b);
}

/** El color nunca dice solo para dónde fue: también la flecha y el signo. */
function TotalsSection({
  period,
  totals,
  previousTotals,
}: {
  period: ReportPeriod;
  totals: Totals;
  previousTotals: Totals;
}) {
  // Sin nada antes se dice eso, en vez de «+∞ %» o «0 % contra $ 0».
  const hadPrevious =
    previousTotals.orders > 0 || !isZero(previousTotals.returned);
  const ifPrevious = (value: string) => (hadPrevious ? value : null);

  return (
    <SectionCard
      id="totales"
      title="Totales"
      hint={
        <>
          Del {rangeName(period)}, comparado con el {rangeName(period.previous)}
          .
        </>
      }
    >
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Total
          title="Vendido"
          value={formatMoney(totals.sold)}
          change={percentChange(totals.sold, previousTotals.sold)}
          previous={ifPrevious(formatMoney(previousTotals.sold))}
          note={
            isZero(totals.returned)
              ? undefined
              : `Ya restados ${formatMoney(totals.returned)} de devoluciones`
          }
        />
        <Total
          title="Órdenes finalizadas"
          value={String(totals.orders)}
          change={integerChange(totals.orders, previousTotals.orders)}
          previous={ifPrevious(String(previousTotals.orders))}
        />
        <Total
          title="Unidades vendidas"
          value={String(totals.units)}
          change={integerChange(totals.units, previousTotals.units)}
          previous={ifPrevious(String(previousTotals.units))}
        />
        <Total
          title="Ticket promedio"
          value={totals.orders ? formatMoney(totals.ticket) : "—"}
          change={
            totals.orders && previousTotals.orders
              ? percentChange(totals.ticket, previousTotals.ticket)
              : null
          }
          previous={
            previousTotals.orders
              ? ifPrevious(formatMoney(previousTotals.ticket))
              : null
          }
          note="Lo que deja una orden, antes de devoluciones"
        />
      </dl>
    </SectionCard>
  );
}

/** Cambio porcentual entre dos cantidades. No son montos: van en JS. */
function integerChange(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

function Total({
  title,
  value,
  change,
  previous,
  note,
}: {
  title: string;
  value: string;
  change: number | null;
  /** El valor del período anterior, o `null` si no hubo nada contra qué. */
  previous: string | null;
  note?: string;
}) {
  const Arrow =
    change === null || change === 0 ? Minus : change > 0 ? ArrowUp : ArrowDown;

  return (
    <div className="flex flex-col gap-0.5 rounded-panel-card border border-border p-3">
      <dt className="text-caption text-ink-secondary">{title}</dt>
      <dd className="text-body-lg font-medium text-ink tabular-nums">
        {value}
      </dd>
      <dd className="flex items-center gap-1 text-caption text-ink-secondary tabular-nums">
        {previous === null ? (
          "Sin ventas en el período anterior"
        ) : change === null ? (
          // Hay un antes, pero no un porcentaje: venía de cero o de negativo.
          <>Antes: {previous}</>
        ) : (
          <>
            <span
              className={cn(
                "flex items-center gap-1 font-medium",
                change > 0 && "text-success",
                change < 0 && "text-danger",
              )}
            >
              <Arrow aria-hidden className="size-3.5 shrink-0" />
              {change > 0 ? "+" : ""}
              {change} %
            </span>
            <span>contra {previous}</span>
          </>
        )}
      </dd>
      {note ? (
        <dd className="text-caption text-ink-secondary">{note}</dd>
      ) : null}
    </div>
  );
}

/** «Negro 3 · Blanco 1», si el producto tiene colores que separar. */
function colorBreakdown(p: SoldProduct): string | null {
  const withColor = p.colors.filter((c) => c.color);
  if (withColor.length === 0) return null;
  return p.colors
    .map((c) => `${c.color ?? "Sin color"} ${c.units}`)
    .join(" · ");
}

function unitsText(n: number): string {
  return n === 1 ? "1 unidad" : `${n} unidades`;
}

function BestSellersSection({
  period,
  products,
}: {
  period: ReportPeriod;
  products: SoldProduct[];
}) {
  const byUnits = period.ranking === "unidades";

  return (
    <SectionCard
      id="mas-vendidos"
      title="Más vendidos"
      hint="Los diez primeros, netos de devoluciones, con el desglose por color."
      actions={
        <AdminTabs
          label="Ordenar el ranking"
          variant="segmentado"
          tabs={RANKINGS.map((r) => ({
            href: urlWithRanking(period, r.value),
            label: r.label,
            isActive: period.ranking === r.value,
          }))}
        />
      }
    >
      {products.length === 0 ? (
        <p className="text-body-sm text-ink-secondary">
          En este período solo hubo devoluciones de ventas anteriores.
        </p>
      ) : (
        <>
          <RankingChart
            measure={byUnits ? "unidades" : "monto"}
            bars={products.map((p) => ({
              id: p.id,
              name: p.name,
              value: byUnits ? p.units : p.sold,
              label: byUnits ? unitsText(p.units) : formatMoney(p.sold),
            }))}
          />

          <div className="overflow-hidden rounded-panel-card border border-border">
            <Table
              capped={false}
              scrollableLabel="Tabla de los más vendidos"
              className="max-sm:[&_td]:px-2 max-sm:[&_th]:px-2"
            >
              <TableHeader>
                <TableRow className="hover:bg-surface-sunken">
                  <TableHead className="w-10 max-sm:hidden" data-align="right">
                    #
                  </TableHead>
                  <TableHead>Producto</TableHead>
                  <TableHead data-align="right" className="w-20 sm:w-24">
                    Unidades
                  </TableHead>
                  <TableHead data-align="right" className="w-32 sm:w-36">
                    Vendido
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.map((p, i) => {
                  const colors = colorBreakdown(p);
                  return (
                    <TableRow key={p.id}>
                      <TableCell
                        data-align="right"
                        className="text-ink-secondary max-sm:hidden"
                      >
                        {i + 1}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col py-1">
                          <span className="text-ink">{p.name}</span>
                          <span className="text-caption text-ink-secondary">
                            {p.brand}
                            {colors ? ` · ${colors}` : null}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell data-align="right">{p.units}</TableCell>
                      <TableCell data-align="right" className="font-medium">
                        {formatMoney(p.sold)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </SectionCard>
  );
}

/** Cuántas barras entran en el gráfico; la tabla las tiene todas. */
const GROUPED_BARS = 8;

function GroupedSection({
  id,
  title,
  column,
  rows,
}: {
  id: string;
  title: string;
  column: string;
  rows: GroupedRow[];
}) {
  const isCropped = rows.length > GROUPED_BARS;

  return (
    <SectionCard
      id={id}
      title={title}
      hint={
        isCropped
          ? `En el gráfico, las ${GROUPED_BARS} que más vendieron; en la tabla, todas.`
          : undefined
      }
    >
      <RankingChart
        measure="monto"
        bars={rows.slice(0, GROUPED_BARS).map((f) => ({
          id: f.id,
          name: f.name,
          value: f.sold,
          label: formatMoney(f.sold),
        }))}
      />

      <div className="overflow-hidden rounded-panel-card border border-border">
        <Table
          capped={false}
          scrollableLabel={`Tabla de ventas ${title.toLowerCase()}`}
          className="max-sm:[&_td]:px-2 max-sm:[&_th]:px-2"
        >
          <TableHeader>
            <TableRow className="hover:bg-surface-sunken">
              <TableHead>{column}</TableHead>
              <TableHead data-align="right" className="w-20 sm:w-24">
                Unidades
              </TableHead>
              <TableHead data-align="right" className="w-32 sm:w-36">
                Vendido
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((f) => (
              <TableRow key={f.id}>
                <TableCell className="text-ink">{f.name}</TableCell>
                <TableCell data-align="right">{f.units}</TableCell>
                <TableCell data-align="right" className="font-medium">
                  {formatMoney(f.sold)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </SectionCard>
  );
}

const ORIGIN_LABELS = {
  web: "Web",
  manual: "Carga manual",
} as const;

function WebAndManual({ origins }: { origins: ByOrigin[] }) {
  const web = origins.find((o) => o.origin === "web")!;
  const manual = origins.find((o) => o.origin === "manual")!;
  const total: Money = add(web.sold, manual.sold);
  const isDrawable =
    !isZero(total) &&
    percentOf(web.sold, total) !== null &&
    percentOf(manual.sold, total) !== null;

  return (
    <SectionCard
      id="web-y-manual"
      title="Web y carga manual"
      hint="Lo que entró por la tienda, contra lo vendido por WhatsApp o en persona y cargado a mano."
    >
      {isDrawable ? (
        <WebAndManualBar web={web.sold} manual={manual.sold} />
      ) : null}

      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {[web, manual].map((o) => {
          const share = percentOf(o.sold, total);
          return (
            <li
              key={o.origin}
              className="flex items-start gap-2 rounded-panel-card border border-border p-3"
            >
              <span
                aria-hidden
                className="mt-1.5 size-2.5 shrink-0 rounded-[2px]"
                style={{ backgroundColor: ORIGIN_COLOR[o.origin] }}
              />
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-caption text-ink-secondary">
                  {ORIGIN_LABELS[o.origin]}
                  {isDrawable && share !== null ? ` · ${share} %` : null}
                </span>
                <span className="text-body-lg font-medium text-ink tabular-nums">
                  {formatMoney(o.sold)}
                </span>
                <span className="text-caption text-ink-secondary">
                  {o.orders === 1
                    ? "1 orden finalizada"
                    : `${o.orders} órdenes finalizadas`}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}
