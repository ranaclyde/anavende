import { strFromU8, unzipSync } from "fflate";
import readExcelFile from "read-excel-file/node";
import { describe, expect, test } from "vitest";

import { buildSpreadsheet, fileName } from "@/modules/reports/excel";
import { readPeriod } from "@/modules/reports/period";
import type { Totals } from "@/modules/reports/queries";

/**
 * Exportación a Excel (RF-28 · TS §15). Sin base: se arma el libro y se vuelve
 * a abrir para mirar lo que de verdad quedó adentro: los valores con
 * `read-excel-file` y el resto en el XML.
 */

const period = readPeriod({}, "2026-10-15");

const totals: Totals = {
  sold: "12500.50",
  returned: "1000.00",
  orders: 4,
  units: 9,
  ticket: "3375.13",
};
const previousTotals: Totals = {
  sold: "10000.00",
  returned: "0",
  orders: 5,
  units: 9,
  ticket: "2000.00",
};

async function open() {
  const file = await buildSpreadsheet({
    period,
    totals,
    previousTotals,
    series: [
      { date: "2026-10-01", sold: "0", orders: 0 },
      { date: "2026-10-02", sold: "12500.50", orders: 4 },
    ],
    products: [
      {
        id: "a",
        name: "Auricular Cloud II",
        brand: "HyperX",
        units: 7,
        sold: "9000.00",
        colors: [
          { color: "Negro", units: 5, sold: "6000.00" },
          { color: "Rojo", units: 2, sold: "3000.00" },
        ],
      },
      {
        id: "b",
        name: "Cable USB-C",
        brand: "Genérica",
        units: 2,
        sold: "3500.50",
        colors: [{ color: null, units: 2, sold: "3500.50" }],
      },
    ],
    categories: [{ id: "c", name: "Auriculares", units: 7, sold: "9000.00" }],
    brands: [{ id: "m", name: "HyperX", units: 7, sold: "9000.00" }],
    origins: [
      { origin: "web", sold: "2500.50", orders: 1 },
      { origin: "manual", sold: "10000.00", orders: 3 },
    ],
    generatedAt: new Date("2026-10-15T15:30:00Z"),
  });

  const [sheets, xml] = await Promise.all([
    readExcelFile(file),
    Promise.resolve(unzipSync(file)),
  ]);
  return { sheets, xml };
}

type Workbook = Awaited<ReturnType<typeof open>>;

function rows({ sheets }: Workbook, name: string) {
  const sheet = sheets.find((h) => h.sheet === name);
  if (!sheet) throw new Error(`No está la hoja «${name}»`);
  return sheet.data;
}

/** El XML de la hoja: el formato, la fila fija y el filtro no son valores. */
function sheetXml(workbook: Workbook, name: string): string {
  const index = workbook.sheets.findIndex((h) => h.sheet === name);
  return strFromU8(workbook.xml[`xl/worksheets/sheet${index + 1}.xml`]);
}

// Los que Excel trae de fábrica y no se escriben en `styles.xml`.
const BUILT_IN_FORMATS: Record<string, string> = {
  "3": "#,##0",
  "9": "0%",
};

/** El formato numérico de una celda, como lo ve Excel. */
function formatOf(workbook: Workbook, name: string, cell: string): string {
  const style = sheetXml(workbook, name).match(
    new RegExp(`<c r="${cell}" s="(\\d+)"`),
  )?.[1];
  if (!style) throw new Error(`La celda ${cell} no tiene estilo`);

  const styles = strFromU8(workbook.xml["xl/styles.xml"]);
  const xfs = styles.match(/<cellXfs[^>]*>(.*?)<\/cellXfs>/)![1];
  const id = [...xfs.matchAll(/<xf\b([^>]*)>/g)][
    Number.parseInt(style, 10)
  ][1].match(/numFmtId="(\d+)"/)?.[1];
  if (!id) throw new Error(`La celda ${cell} no tiene formato`);

  const custom = styles.match(
    new RegExp(`<numFmt numFmtId="${id}" formatCode="([^"]*)"`),
  )?.[1];
  return (custom ?? BUILT_IN_FORMATS[id]).replaceAll("&quot;", '"');
}

describe("la planilla de reportes (RF-28)", () => {
  test("una hoja por reporte, en el orden de la pantalla", async () => {
    const { sheets } = await open();
    expect(sheets.map((h) => h.sheet)).toEqual([
      "Totales",
      "Ventas por día",
      "Más vendidos",
      "Por color",
      "Por categoría",
      "Por marca",
      "Web y carga manual",
    ]);
  });

  test("los totales dicen el período y comparan con el anterior", async () => {
    const workbook = await open();
    const sheet = rows(workbook, "Totales");
    expect(sheet[1][0]).toBe("Período: del 1–15 de octubre de 2026");
    expect(sheet[2][0]).toBe("Comparado con: el 1–15 de septiembre de 2026");
    // La hora es la de acá: 15:30 UTC son las 12:30.
    expect(sheet[3][0]).toBe("Generado el 15/10/2026, 12:30");

    expect(sheet[7].slice(0, 2)).toEqual(["Vendido", 12500.5]);
    expect(formatOf(workbook, "Totales", "B8")).toBe(
      '"$" #,##0.00;-"$" #,##0.00',
    );
    expect(sheet[7][3]).toBe(0.25);
    expect(formatOf(workbook, "Totales", "D8")).toBe("0%");

    // Órdenes: de 5 a 4 es −20 %; las unidades no cambiaron.
    expect(sheet[9][3]).toBe(-0.2);
    expect(sheet[10][3]).toBe(0);
  });

  test("los montos y las fechas son números y fechas, no texto", async () => {
    const workbook = await open();
    const dayRow = rows(workbook, "Ventas por día")[2];
    expect(dayRow).toEqual([new Date("2026-10-02T00:00:00Z"), 12500.5, 4]);
    expect(formatOf(workbook, "Ventas por día", "A3")).toBe("dd/mm/yyyy");
    expect(formatOf(workbook, "Ventas por día", "C3")).toBe("#,##0");
  });

  test("más vendidos con puesto, y el desglose por color en su hoja", async () => {
    const workbook = await open();
    expect(rows(workbook, "Más vendidos")[1]).toEqual([
      1,
      "Auricular Cloud II",
      "HyperX",
      7,
      9000,
    ]);

    expect(
      rows(workbook, "Por color")
        .slice(1)
        .map((f) => [f[0], f[2]]),
    ).toEqual([
      ["Auricular Cloud II", "Negro"],
      ["Auricular Cloud II", "Rojo"],
      ["Cable USB-C", "Sin color"],
    ]);
  });

  test("web y manual con la parte de cada uno", async () => {
    const workbook = await open();
    const sheet = rows(workbook, "Web y carga manual");
    expect(sheet[1]).toEqual(["Web", 2500.5, 1, 0.2]);
    expect(sheet[2]).toEqual(["Carga manual", 10000, 3, 0.8]);
    expect(formatOf(workbook, "Web y carga manual", "D2")).toBe("0%");
  });

  test("el encabezado de cada tabla queda fijo y con filtro", async () => {
    const xml = sheetXml(await open(), "Por categoría");
    expect(xml).toMatch(/<pane [^>]*ySplit="1"[^>]*state="frozen"/);
    expect(xml).toContain('<autoFilter ref="A1:C2"/>');
  });
});

test("el nombre del archivo dice el período", () => {
  expect(fileName({ from: "2026-10-01", to: "2026-10-15" })).toBe(
    "reportes-de-ventas-2026-10-01-a-2026-10-15.xlsx",
  );
  expect(fileName({ from: "2026-10-15", to: "2026-10-15" })).toBe(
    "reportes-de-ventas-2026-10-15.xlsx",
  );
});
