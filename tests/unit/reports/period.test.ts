import { describe, expect, test } from "vitest";

import {
  todayInZone,
  readPeriod,
  previousPeriod,
  urlWithRanking,
  exportUrl,
  periodUrl,
} from "@/modules/reports/period";

/**
 * El período de los reportes y su anterior equivalente (RF-28). «Hoy» se pasa
 * a mano para que el test no dependa del día en que corre.
 */

const TODAY_FORMAT = "2026-10-15";

describe("los atajos de RF-28", () => {
  test("sin nada en la URL es este mes, hasta hoy", () => {
    const p = readPeriod({}, TODAY_FORMAT);
    expect(p).toMatchObject({
      preset: "este-mes",
      from: "2026-10-01",
      to: "2026-10-15",
      grouping: "dia",
      ranking: "ingresos",
    });
  });

  test("hoy, últimos 7 días y mes anterior", () => {
    expect(readPeriod({ periodo: "hoy" }, TODAY_FORMAT)).toMatchObject({
      from: TODAY_FORMAT,
      to: TODAY_FORMAT,
    });
    // Siete días con hoy adentro.
    expect(readPeriod({ periodo: "7-dias" }, TODAY_FORMAT)).toMatchObject({
      from: "2026-10-09",
      to: TODAY_FORMAT,
    });
    expect(readPeriod({ periodo: "mes-anterior" }, TODAY_FORMAT)).toMatchObject(
      {
        from: "2026-09-01",
        to: "2026-09-30",
      },
    );
  });

  test("el mes anterior en enero es diciembre del año anterior", () => {
    expect(readPeriod({ periodo: "mes-anterior" }, "2027-01-10")).toMatchObject(
      { from: "2026-12-01", to: "2026-12-31" },
    );
  });

  test("un atajo que no existe vuelve a este mes", () => {
    expect(readPeriod({ periodo: "ayer" }, TODAY_FORMAT).preset).toBe(
      "este-mes",
    );
  });
});

describe("el rango personalizado", () => {
  test("con fechas es personalizado, aunque traiga un atajo", () => {
    const p = readPeriod(
      { periodo: "hoy", desde: "2026-08-03", hasta: "2026-08-20" },
      TODAY_FORMAT,
    );
    expect(p).toMatchObject({
      preset: "personalizado",
      from: "2026-08-03",
      to: "2026-08-20",
    });
  });

  test("dado vuelta se endereza", () => {
    expect(
      readPeriod({ desde: "2026-08-20", hasta: "2026-08-03" }, TODAY_FORMAT),
    ).toMatchObject({ from: "2026-08-03", to: "2026-08-20" });
  });

  test("con una sola fecha, la otra se completa", () => {
    // Sin «hasta», es hasta hoy; sin «desde», es ese único día.
    expect(readPeriod({ desde: "2026-10-01" }, TODAY_FORMAT)).toMatchObject({
      from: "2026-10-01",
      to: TODAY_FORMAT,
    });
    expect(readPeriod({ hasta: "2026-10-03" }, TODAY_FORMAT)).toMatchObject({
      from: "2026-10-03",
      to: "2026-10-03",
    });
  });

  test("una fecha que no existe se descarta", () => {
    expect(readPeriod({ desde: "2026-02-31" }, TODAY_FORMAT).preset).toBe(
      "este-mes",
    );
  });

  test("más de 62 días se agrupa por mes", () => {
    expect(
      readPeriod({ desde: "2026-01-01", hasta: "2026-03-03" }, TODAY_FORMAT)
        .grouping,
    ).toBe("dia");
    expect(
      readPeriod({ desde: "2026-01-01", hasta: "2026-03-04" }, TODAY_FORMAT)
        .grouping,
    ).toBe("mes");
  });
});

describe("el período anterior equivalente", () => {
  test("este mes va contra los mismos días del mes pasado", () => {
    expect(previousPeriod({ from: "2026-10-01", to: "2026-10-15" })).toEqual({
      from: "2026-09-01",
      to: "2026-09-15",
    });
  });

  test("un mes entero va contra el mes entero anterior, aunque sea más corto", () => {
    expect(previousPeriod({ from: "2026-03-01", to: "2026-03-31" })).toEqual({
      from: "2026-02-01",
      to: "2026-02-28",
    });
    expect(previousPeriod({ from: "2026-09-01", to: "2026-09-30" })).toEqual({
      from: "2026-08-01",
      to: "2026-08-31",
    });
  });

  test("el 31 de un mes contra uno de 30 se recorta al 30", () => {
    expect(previousPeriod({ from: "2026-10-01", to: "2026-10-31" })).toEqual({
      from: "2026-09-01",
      to: "2026-09-30",
    });
    expect(previousPeriod({ from: "2026-05-01", to: "2026-05-30" })).toEqual({
      from: "2026-04-01",
      to: "2026-04-30",
    });
  });

  test("varios meses enteros van contra la misma cantidad antes", () => {
    expect(previousPeriod({ from: "2026-04-01", to: "2026-06-30" })).toEqual({
      from: "2026-01-01",
      to: "2026-03-31",
    });
  });

  test("cualquier otro rango va contra los mismos días justo antes", () => {
    expect(previousPeriod({ from: "2026-10-15", to: "2026-10-15" })).toEqual({
      from: "2026-10-14",
      to: "2026-10-14",
    });
    expect(previousPeriod({ from: "2026-10-09", to: "2026-10-15" })).toEqual({
      from: "2026-10-02",
      to: "2026-10-08",
    });
    // Cruzando un cambio de mes y de año.
    expect(previousPeriod({ from: "2027-01-03", to: "2027-01-05" })).toEqual({
      from: "2026-12-31",
      to: "2027-01-02",
    });
  });
});

describe("la URL", () => {
  test("lo de fábrica no se escribe", () => {
    expect(periodUrl({ preset: "este-mes" })).toBe("/admin/reportes");
    expect(periodUrl({ preset: "hoy" })).toBe("/admin/reportes?periodo=hoy");
    expect(periodUrl({ from: "2026-08-03", to: "2026-08-20" })).toBe(
      "/admin/reportes?desde=2026-08-03&hasta=2026-08-20",
    );
  });

  test("cambiar el ranking conserva el período", () => {
    const p = readPeriod(
      { desde: "2026-08-03", hasta: "2026-08-20" },
      TODAY_FORMAT,
    );
    expect(urlWithRanking(p, "unidades")).toBe(
      "/admin/reportes?desde=2026-08-03&hasta=2026-08-20&ranking=unidades",
    );
    expect(urlWithRanking(readPeriod({}, TODAY_FORMAT), "unidades")).toBe(
      "/admin/reportes?ranking=unidades",
    );
  });

  test("la exportación lleva el mismo período y ranking que la pantalla (F9.2)", () => {
    expect(exportUrl(readPeriod({}, TODAY_FORMAT))).toBe(
      "/admin/reportes/export",
    );
    expect(
      exportUrl(
        readPeriod(
          { desde: "2026-08-03", hasta: "2026-08-20", ranking: "unidades" },
          TODAY_FORMAT,
        ),
      ),
    ).toBe(
      "/admin/reportes/export?desde=2026-08-03&hasta=2026-08-20&ranking=unidades",
    );
    expect(exportUrl(readPeriod({ periodo: "hoy" }, TODAY_FORMAT))).toBe(
      "/admin/reportes/export?periodo=hoy",
    );
  });

  test("ida y vuelta: lo que escribe la URL es lo que se lee", () => {
    const p = readPeriod(
      { periodo: "7-dias", ranking: "unidades" },
      TODAY_FORMAT,
    );
    const url = new URL(urlWithRanking(p, p.ranking), "http://x");
    expect(
      readPeriod(Object.fromEntries(url.searchParams), TODAY_FORMAT),
    ).toEqual(p);
  });
});

test("hoy es el de acá, no el del servidor", () => {
  // 01:30 del 16 en UTC son las 22:30 del 15 en Argentina.
  expect(todayInZone(new Date("2026-10-16T01:30:00Z"))).toBe("2026-10-15");
});
