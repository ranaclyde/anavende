// Sin `server-only`: el período vive en la URL, la consulta lo lee y la barra
// lo escribe. Las fechas son días de acá (`AAAA-MM-DD`, extremos incluidos); el
// corte a instantes lo hace la consulta con `AT TIME ZONE`.

import { TIME_ZONE } from "@/lib/dates";
import { dateParam, oneOf, type SearchParamsRecord } from "@/lib/url-filters";

export type { SearchParamsRecord };

export const PRESETS = [
  { value: "hoy", label: "Hoy" },
  { value: "7-dias", label: "Últimos 7 días" },
  { value: "este-mes", label: "Este mes" },
  { value: "mes-anterior", label: "Mes anterior" },
] as const;

export type Preset = (typeof PRESETS)[number]["value"] | "personalizado";

/** Lo mismo que cuenta el inicio del panel, para que coincida el número. */
export const DEFAULT_PRESET = "este-mes" satisfies Preset;

export const RANKINGS = [
  { value: "ingresos", label: "Por ingresos" },
  { value: "unidades", label: "Por unidades" },
] as const;

export type Ranking = (typeof RANKINGS)[number]["value"];

export type DateRange = { from: string; to: string };

export type ReportPeriod = DateRange & {
  preset: Preset;
  previous: DateRange;
  /** El gráfico va por día hasta 62 días, y por mes más allá. */
  grouping: "dia" | "mes";
  ranking: Ranking;
};

const MAX_DAYS_BY_DAY = 62;

/** `en-CA` es la que escribe `AAAA-MM-DD`. */
const TODAY_FORMAT = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function todayInZone(now: Date = new Date()): string {
  return TODAY_FORMAT.format(now);
}

// Los días se cuentan en UTC a propósito: en UTC ningún día dura 23 horas.

function toDate(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

function toDay(f: Date): string {
  return f.toISOString().slice(0, 10);
}

export function addDays(day: string, n: number): string {
  const f = toDate(day);
  f.setUTCDate(f.getUTCDate() + n);
  return toDay(f);
}

function daysBetween(from: string, to: string): number {
  return Math.round((toDate(to).getTime() - toDate(from).getTime()) / 864e5);
}

function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

/** El mismo día `n` meses antes o después, recortado al último si no existe. */
function addMonths(day: string, n: number, toLastDay = false): string {
  const f = toDate(day);
  const year = f.getUTCFullYear();
  const month = f.getUTCMonth() + n;
  const last = lastDayOfMonth(year, month);
  const d = toLastDay ? last : Math.min(f.getUTCDate(), last);
  return toDay(new Date(Date.UTC(year, month, d)));
}

function isLastDayOfMonth(day: string): boolean {
  const f = toDate(day);
  return f.getUTCDate() === lastDayOfMonth(f.getUTCFullYear(), f.getUTCMonth());
}

function firstOfMonth(day: string): string {
  return `${day.slice(0, 8)}01`;
}

/**
 * Si arranca el 1°, mes contra mes (septiembre entero contra agosto entero);
 * si no, contra los mismos días inmediatamente antes.
 */
export function previousPeriod({ from, to }: DateRange): DateRange {
  if (from.endsWith("-01")) {
    const a = toDate(from);
    const b = toDate(to);
    const months =
      (b.getUTCFullYear() - a.getUTCFullYear()) * 12 +
      (b.getUTCMonth() - a.getUTCMonth()) +
      1;
    return {
      from: addMonths(from, -months),
      to: addMonths(to, -months, isLastDayOfMonth(to)),
    };
  }

  const length = daysBetween(from, to) + 1;
  return { from: addDays(from, -length), to: addDays(from, -1) };
}

export function presetRange(
  preset: Exclude<Preset, "personalizado">,
  today: string,
): DateRange {
  switch (preset) {
    case "hoy":
      return { from: today, to: today };
    case "7-dias":
      // Hoy y los seis anteriores.
      return { from: addDays(today, -6), to: today };
    case "este-mes":
      return { from: firstOfMonth(today), to: today };
    case "mes-anterior": {
      const from = addMonths(firstOfMonth(today), -1);
      return { from, to: addMonths(from, 0, true) };
    }
  }
}

/** Entero y no hasta hoy: el gráfico del inicio dibuja vacíos los que faltan. */
export function wholeMonth(today: string): DateRange {
  const from = firstOfMonth(today);
  return { from, to: addMonths(from, 0, true) };
}

/**
 * No falla nunca. Con fechas, el atajo se ignora; con una sola, la otra se
 * completa, y dadas vuelta se enderezan.
 */
export function readPeriod(
  params: SearchParamsRecord,
  today: string = todayInZone(),
): ReportPeriod {
  const ranking = oneOf(params.ranking, RANKINGS, "ingresos");
  let from = dateParam(params.desde);
  let to = dateParam(params.hasta);

  let preset: Preset;
  if (from || to) {
    preset = "personalizado";
    if (!to) to = from > today ? from : today;
    if (!from) from = to;
    if (from > to) [from, to] = [to, from];
  } else {
    preset = oneOf(params.periodo, PRESETS, DEFAULT_PRESET);
    ({ from, to } = presetRange(preset, today));
  }

  return {
    preset,
    from,
    to,
    previous: previousPeriod({ from, to }),
    grouping: daysBetween(from, to) + 1 <= MAX_DAYS_BY_DAY ? "dia" : "mes",
    ranking,
  };
}

/** Lo que coincide con lo de fábrica no se escribe. */
export function periodUrl(
  changes:
    | { preset: Exclude<Preset, "personalizado">; ranking?: Ranking }
    | { from: string; to: string; ranking?: Ranking },
  base = "/admin/reportes",
): string {
  const params = new URLSearchParams();
  if ("preset" in changes) {
    if (changes.preset !== DEFAULT_PRESET)
      params.set("periodo", changes.preset);
  } else {
    params.set("desde", changes.from);
    params.set("hasta", changes.to);
  }
  if (changes.ranking && changes.ranking !== "ingresos") {
    params.set("ranking", changes.ranking);
  }

  const query = params.toString();
  return query ? `${base}?${query}` : base;
}

export function urlWithRanking(
  period: ReportPeriod,
  ranking: Ranking,
  base?: string,
): string {
  return period.preset === "personalizado"
    ? periodUrl({ from: period.from, to: period.to, ranking }, base)
    : periodUrl({ preset: period.preset, ranking }, base);
}

/** Con la misma función que la página, para que exporte lo que se ve. */
export function exportUrl(period: ReportPeriod): string {
  return urlWithRanking(period, period.ranking, "/admin/reportes/export");
}
