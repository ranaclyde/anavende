import ExcelJS from "exceljs";
import { describe, expect, test } from "vitest";

import { buildSpreadsheet, fileName } from "@/modules/reports/excel";
import { readPeriod } from "@/modules/reports/period";
import type { Totals } from "@/modules/reports/queries";

/**
 * Exportación a Excel (RF-28 · TS §15). Sin base: se arma el libro y se vuelve
 * a abrir con ExcelJS para mirar lo que de verdad quedó adentro.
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

  const workbook = new ExcelJS.Workbook();
  // Los tipos de ExcelJS piden un `ArrayBuffer` (su `Buffer` es eso), no el
  // `Buffer` de Node: se le pasa justo el pedazo que ocupa el archivo.
  await workbook.xlsx.load(
    file.buffer.slice(
      file.byteOffset,
      file.byteOffset + file.byteLength,
    ) as ArrayBuffer,
  );
  return workbook;
}

describe("la planilla de reportes (RF-28)", () => {
  test("una hoja por reporte, en el orden de la pantalla", async () => {
    const workbook = await open();
    expect(workbook.worksheets.map((h) => h.name)).toEqual([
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
    const sheet = (await open()).getWorksheet("Totales")!;
    expect(sheet.getCell("A2").value).toBe(
      "Período: del 1–15 de octubre de 2026",
    );
    expect(sheet.getCell("A3").value).toBe(
      "Comparado con: el 1–15 de septiembre de 2026",
    );
    // La hora es la de acá: 15:30 UTC son las 12:30.
    expect(sheet.getCell("A4").value).toBe("Generado el 15/10/2026, 12:30");

    const soldRow = sheet.getRow(8);
    expect(soldRow.getCell(1).value).toBe("Vendido");
    expect(soldRow.getCell(2).value).toBe(12500.5);
    expect(soldRow.getCell(2).numFmt).toBe('"$" #,##0.00;-"$" #,##0.00');
    expect(soldRow.getCell(4).value).toBe(0.25);
    expect(soldRow.getCell(4).numFmt).toBe("0%");

    // Órdenes: de 5 a 4 es −20 %; las unidades no cambiaron.
    expect(sheet.getRow(10).getCell(4).value).toBe(-0.2);
    expect(sheet.getRow(11).getCell(4).value).toBe(0);
  });

  test("los montos y las fechas son números y fechas, no texto", async () => {
    const sheet = (await open()).getWorksheet("Ventas por día")!;
    const dayRow = sheet.getRow(3);
    expect(dayRow.getCell(1).value).toEqual(new Date("2026-10-02T00:00:00Z"));
    expect(dayRow.getCell(1).numFmt).toBe("dd/mm/yyyy");
    expect(dayRow.getCell(2).value).toBe(12500.5);
    expect(dayRow.getCell(3).value).toBe(4);
  });

  test("más vendidos con puesto, y el desglose por color en su hoja", async () => {
    const workbook = await open();
    const bestSellers = workbook.getWorksheet("Más vendidos")!;
    expect(bestSellers.getRow(2).values).toEqual([
      undefined,
      1,
      "Auricular Cloud II",
      "HyperX",
      7,
      9000,
    ]);

    const colors = workbook.getWorksheet("Por color")!;
    expect(
      colors
        .getRows(2, 3)!
        .map((f) => [f.getCell(1).value, f.getCell(3).value]),
    ).toEqual([
      ["Auricular Cloud II", "Negro"],
      ["Auricular Cloud II", "Rojo"],
      ["Cable USB-C", "Sin color"],
    ]);
  });

  test("web y manual con la parte de cada uno", async () => {
    const sheet = (await open()).getWorksheet("Web y carga manual")!;
    expect(sheet.getRow(2).values).toEqual([undefined, "Web", 2500.5, 1, 0.2]);
    expect(sheet.getRow(3).values).toEqual([
      undefined,
      "Carga manual",
      10000,
      3,
      0.8,
    ]);
  });

  test("el encabezado de cada tabla queda fijo y con filtro", async () => {
    const sheet = (await open()).getWorksheet("Por categoría")!;
    expect(sheet.views[0]).toMatchObject({ state: "frozen", ySplit: 1 });
    expect(sheet.autoFilter).toBeTruthy();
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
