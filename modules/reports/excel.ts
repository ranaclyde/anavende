import "server-only";

import ExcelJS from "exceljs";

import { dateWithTime } from "@/lib/dates";
import {
  toSpreadsheetNumber,
  percentOf,
  sum,
  percentChange,
  type Money,
} from "@/lib/money";
import type { ReportPeriod, DateRange } from "@/modules/reports/period";
import type {
  GroupedRow,
  ByOrigin,
  SoldProduct,
  SalesPoint,
  Totals,
} from "@/modules/reports/queries";

// Los números van como números y el formato es de la celda (`numFmt`): un
// texto «$ 12.500,00» no se suma ni se filtra. Las fechas van a la medianoche
// UTC: Excel no tiene zonas, y así el día se lee igual en cualquier máquina.

export type SpreadsheetData = {
  period: ReportPeriod;
  totals: Totals;
  previousTotals: Totals;
  series: SalesPoint[];
  /** Todos, no solo los diez de la pantalla. */
  products: SoldProduct[];
  categories: GroupedRow[];
  brands: GroupedRow[];
  origins: ByOrigin[];
  /** Se pasa para poder probarlo. */
  generatedAt: Date;
};

/** Los negativos con signo, no entre paréntesis. */
const CURRENCY_FORMAT = '"$" #,##0.00;-"$" #,##0.00';
const INTEGER_FORMAT = "#,##0";
const PERCENT_FORMAT = "0%";
const DAY_FORMAT = "dd/mm/yyyy";
const MONTH_FORMAT = "mmmm yyyy";

const ORIGIN_LABELS = { web: "Web", manual: "Carga manual" } as const;

export function fileName({ from, to }: DateRange): string {
  return from === to
    ? `reportes-de-ventas-${from}.xlsx`
    : `reportes-de-ventas-${from}-a-${to}.xlsx`;
}

function toDate(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

const LONG_DAY = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function rangeName({ from, to }: DateRange): string {
  return from === to
    ? LONG_DAY.format(toDate(from))
    : LONG_DAY.formatRange(toDate(from), toDate(to));
}

/** Anchos a mano: ExcelJS no los calcula, y un monto angosto sale «########». */
function sheetWithTable(
  workbook: ExcelJS.Workbook,
  name: string,
  columns: { title: string; width: number; format?: string }[],
  rows: (string | number | Date | null)[][],
): ExcelJS.Worksheet {
  const sheet = workbook.addWorksheet(name, {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  sheet.columns = columns.map((c) => ({
    header: c.title,
    width: c.width,
    style: c.format ? { numFmt: c.format } : {},
  }));

  const header = sheet.getRow(1);
  header.font = { bold: true };
  header.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFF2F4F5" },
  };

  sheet.addRows(rows);

  if (rows.length > 0) {
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: columns.length },
    };
  }

  return sheet;
}

/** Como fracción, para el formato `0%`. */
function change(current: number, previous: number): number | null {
  return previous > 0 ? (current - previous) / previous : null;
}

function amountChange(current: Money, previous: Money): number | null {
  const v = percentChange(current, previous);
  return v === null ? null : v / 100;
}

export async function buildSpreadsheet(data: SpreadsheetData): Promise<Buffer> {
  const { period, totals, previousTotals } = data;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "AnaVende";
  workbook.created = data.generatedAt;

  // La primera hoja dice qué período es: quien lo abre después no tiene la URL.
  const totalsSheet = workbook.addWorksheet("Totales");
  totalsSheet.columns = [
    { width: 26 },
    { width: 20 },
    { width: 20 },
    { width: 14 },
  ];
  totalsSheet.addRows([
    ["Reportes de ventas — AnaVende"],
    [`Período: del ${rangeName(period)}`],
    [`Comparado con: el ${rangeName(period.previous)}`],
    [`Generado el ${dateWithTime(data.generatedAt.toISOString())}`],
    [
      "Órdenes finalizadas, menos lo devuelto. Las devoluciones restan el día en que se registran.",
    ],
    [],
  ]);
  totalsSheet.getRow(1).font = { bold: true, size: 14 };

  const headerRow = totalsSheet.addRow([
    "Indicador",
    "Período",
    "Período anterior",
    "Cambio",
  ]);
  headerRow.font = { bold: true };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFF2F4F5" },
  };

  const withTicket = totals.orders > 0 && previousTotals.orders > 0;
  const indicators: [string, number, number, number | null, string][] = [
    [
      "Vendido",
      toSpreadsheetNumber(totals.sold),
      toSpreadsheetNumber(previousTotals.sold),
      amountChange(totals.sold, previousTotals.sold),
      CURRENCY_FORMAT,
    ],
    [
      "Devoluciones restadas",
      toSpreadsheetNumber(totals.returned),
      toSpreadsheetNumber(previousTotals.returned),
      null,
      CURRENCY_FORMAT,
    ],
    [
      "Órdenes finalizadas",
      totals.orders,
      previousTotals.orders,
      change(totals.orders, previousTotals.orders),
      INTEGER_FORMAT,
    ],
    [
      "Unidades vendidas",
      totals.units,
      previousTotals.units,
      change(totals.units, previousTotals.units),
      INTEGER_FORMAT,
    ],
    [
      "Ticket promedio",
      toSpreadsheetNumber(totals.ticket),
      toSpreadsheetNumber(previousTotals.ticket),
      withTicket ? amountChange(totals.ticket, previousTotals.ticket) : null,
      CURRENCY_FORMAT,
    ],
  ];
  for (const [name, current, previous, delta, format] of indicators) {
    const row = totalsSheet.addRow([name, current, previous, delta]);
    row.getCell(2).numFmt = format;
    row.getCell(3).numFmt = format;
    row.getCell(4).numFmt = PERCENT_FORMAT;
  }

  const byDay = period.grouping === "dia";
  sheetWithTable(
    workbook,
    byDay ? "Ventas por día" : "Ventas por mes",
    [
      {
        title: byDay ? "Día" : "Mes",
        width: 16,
        format: byDay ? DAY_FORMAT : MONTH_FORMAT,
      },
      { title: "Vendido", width: 18, format: CURRENCY_FORMAT },
      { title: "Órdenes finalizadas", width: 20, format: INTEGER_FORMAT },
    ],
    data.series.map((p) => [
      toDate(p.date),
      toSpreadsheetNumber(p.sold),
      p.orders,
    ]),
  );

  // El desglose por color va en su propia hoja, para poder filtrarlo.
  sheetWithTable(
    workbook,
    "Más vendidos",
    [
      { title: "Puesto", width: 8, format: INTEGER_FORMAT },
      { title: "Producto", width: 40 },
      { title: "Marca", width: 18 },
      { title: "Unidades", width: 12, format: INTEGER_FORMAT },
      { title: "Vendido", width: 18, format: CURRENCY_FORMAT },
    ],
    data.products.map((p, i) => [
      i + 1,
      p.name,
      p.brand,
      p.units,
      toSpreadsheetNumber(p.sold),
    ]),
  );

  sheetWithTable(
    workbook,
    "Por color",
    [
      { title: "Producto", width: 40 },
      { title: "Marca", width: 18 },
      { title: "Color", width: 16 },
      { title: "Unidades", width: 12, format: INTEGER_FORMAT },
      { title: "Vendido", width: 18, format: CURRENCY_FORMAT },
    ],
    data.products.flatMap((p) =>
      p.colors.map((c) => [
        p.name,
        p.brand,
        c.color ?? "Sin color",
        c.units,
        toSpreadsheetNumber(c.sold),
      ]),
    ),
  );

  for (const [name, column, rows] of [
    ["Por categoría", "Categoría", data.categories],
    ["Por marca", "Marca", data.brands],
  ] as const) {
    sheetWithTable(
      workbook,
      name,
      [
        { title: column, width: 26 },
        { title: "Unidades", width: 12, format: INTEGER_FORMAT },
        { title: "Vendido", width: 18, format: CURRENCY_FORMAT },
      ],
      rows.map((f) => [f.name, f.units, toSpreadsheetNumber(f.sold)]),
    );
  }

  // `sum` es la suma exacta de `lib/money`.
  const total = sum(data.origins.map((o) => o.sold));
  sheetWithTable(
    workbook,
    "Web y carga manual",
    [
      { title: "Origen", width: 16 },
      { title: "Vendido", width: 18, format: CURRENCY_FORMAT },
      { title: "Órdenes finalizadas", width: 20, format: INTEGER_FORMAT },
      { title: "Parte de lo vendido", width: 20, format: PERCENT_FORMAT },
    ],
    data.origins.map((o) => {
      const part = percentOf(o.sold, total);
      return [
        ORIGIN_LABELS[o.origin],
        toSpreadsheetNumber(o.sold),
        o.orders,
        part === null ? null : part / 100,
      ];
    }),
  );

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
