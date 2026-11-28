import "server-only";

import { sql, type SQL } from "drizzle-orm";

import { db } from "@/db";
import { TIME_ZONE } from "@/lib/dates";
import type { Money } from "@/lib/money";
import type { DateRange, Ranking } from "@/modules/reports/period";

// Qué es una venta y cuándo resta una devolución: TECHNICAL-SPEC §15. Lo de la
// orden suma `orders.total`, como el tablero del inicio; lo del producto suma
// los renglones. Coinciden porque todo camino de escritura deja
// `total = SUM(subtotal)`.

function bounds({ from, to }: DateRange): { start: SQL; end: SQL } {
  return {
    start: sql`((${from}::date)::timestamp AT TIME ZONE ${TIME_ZONE})`,
    end: sql`((${to}::date + 1)::timestamp AT TIME ZONE ${TIME_ZONE})`,
  };
}

function soldOrders(range: DateRange): SQL {
  const { start, end } = bounds(range);
  return sql`
    SELECT o.id, o.origin, o.total, o.finalized_at
      FROM orders o
     WHERE o.status = 'finalizada'
       AND o.finalized_at >= ${start}
       AND o.finalized_at <  ${end}`;
}

/** Los renglones devueltos en el rango, con lo que valían al venderse. */
function returnedLines(range: DateRange): SQL {
  const { start, end } = bounds(range);
  return sql`
    SELECT ri.quantity AS unidades,
           ri.quantity * oi.unit_price AS monto,
           oi.variant_id, oi.product_name, oi.brand_name, oi.color_name,
           o.origin, r.created_at
      FROM returns r
      JOIN return_items ri ON ri.return_id = r.id
      JOIN order_items  oi ON oi.id = ri.order_item_id
      JOIN orders       o  ON o.id = oi.order_id
     WHERE r.status = 'registrada'
       AND r.created_at >= ${start}
       AND r.created_at <  ${end}`;
}

export type Totals = {
  /** Neto de devoluciones. Puede dar negativo. */
  sold: Money;
  returned: Money;
  orders: number;
  /** Menos las devueltas. */
  units: number;
  /**
   * Antes de las devoluciones: una devolución de hoy suele ser de una orden de
   * otro mes, y bajaría el ticket de órdenes que no la tuvieron.
   */
  ticket: Money;
};

export async function periodTotals(range: DateRange): Promise<Totals> {
  const [row] = await db.execute<Totals>(sql`
    WITH vendidas AS (${soldOrders(range)}),
         v AS (SELECT COALESCE(sum(total), 0) AS bruto,
                      count(*)::int           AS ordenes
                 FROM vendidas),
         u AS (SELECT COALESCE(sum(oi.quantity), 0)::int AS unidades
                 FROM order_items oi
                 JOIN vendidas ON vendidas.id = oi.order_id),
         d AS (SELECT COALESCE(sum(monto), 0)         AS monto,
                      COALESCE(sum(unidades), 0)::int AS unidades
                 FROM (${returnedLines(range)}) AS dev)
    SELECT (v.bruto - d.monto)::text                               AS sold,
           d.monto::text                                           AS returned,
           v.ordenes                                               AS orders,
           u.unidades - d.unidades                                 AS units,
           COALESCE(round(v.bruto / NULLIF(v.ordenes, 0), 2), 0)::text AS ticket
      FROM v, u, d`);

  return row;
}

export type SalesPoint = {
  /** `AAAA-MM-DD`: el día, o el 1° del mes si se agrupa por mes. */
  date: string;
  sold: Money;
  orders: number;
};

/** Con los días sin ventas en cero, para que el gráfico no salte del 3 al 5. */
export async function salesOverTime(
  range: DateRange,
  grouping: "dia" | "mes",
): Promise<SalesPoint[]> {
  const unit = grouping === "dia" ? "day" : "month";
  const step = `1 ${unit}`;

  return [
    ...(await db.execute<SalesPoint>(sql`
      WITH pasos AS (
             SELECT p::date AS dia
               FROM generate_series(date_trunc(${unit}, ${range.from}::timestamp),
                                    ${range.to}::timestamp,
                                    ${step}::interval) AS p),
           v AS (
             SELECT date_trunc(${unit}, finalized_at AT TIME ZONE ${TIME_ZONE})::date AS dia,
                    sum(total)       AS monto,
                    count(*)::int    AS ordenes
               FROM (${soldOrders(range)}) AS vendidas
              GROUP BY 1),
           d AS (
             SELECT date_trunc(${unit}, created_at AT TIME ZONE ${TIME_ZONE})::date AS dia,
                    sum(monto) AS monto
               FROM (${returnedLines(range)}) AS dev
              GROUP BY 1)
      SELECT to_char(pasos.dia, 'YYYY-MM-DD')                        AS "date",
             (COALESCE(v.monto, 0) - COALESCE(d.monto, 0))::text     AS sold,
             COALESCE(v.ordenes, 0)                                  AS orders
        FROM pasos
        LEFT JOIN v USING (dia)
        LEFT JOIN d USING (dia)
       ORDER BY pasos.dia`)),
  ];
}

/**
 * Con signo: lo devuelto resta. Nombre y marca son los de hoy, con los del
 * renglón de respaldo: la categoría hay que buscarla en el producto, y si no
 * fueran todos al día un producto renombrado saldría en dos filas.
 */
function saleLines(range: DateRange): SQL {
  return sql`
    WITH vendidas AS (${soldOrders(range)}),
         l AS (
           SELECT oi.variant_id, oi.product_name, oi.brand_name, oi.color_name,
                  oi.quantity AS unidades, oi.subtotal AS monto
             FROM order_items oi
             JOIN vendidas ON vendidas.id = oi.order_id
           UNION ALL
           SELECT variant_id, product_name, brand_name, color_name,
                  -unidades, -monto
             FROM (${returnedLines(range)}) AS dev)
    SELECT COALESCE(p.id::text, 'pedido:' || l.product_name) AS producto_id,
           COALESCE(p.name, l.product_name)                 AS producto,
           COALESCE(b.id::text, 'pedido:' || l.brand_name)   AS marca_id,
           COALESCE(b.name, l.brand_name)                   AS marca,
           COALESCE(c.id::text, 'sin-categoria')            AS categoria_id,
           COALESCE(c.name, 'Sin categoría')                AS categoria,
           l.color_name                                     AS color,
           l.unidades, l.monto
      FROM l
      LEFT JOIN product_variants v ON v.id = l.variant_id
      LEFT JOIN products   p ON p.id = v.product_id
      LEFT JOIN brands     b ON b.id = p.brand_id
      LEFT JOIN categories c ON c.id = p.category_id`;
}

export type GroupedRow = {
  id: string;
  name: string;
  units: number;
  sold: Money;
};

/** Sin tope: son decenas. Lo que quedó en cero exacto no se lista. */
export async function groupedSales(
  range: DateRange,
  by: "categoria" | "marca",
): Promise<GroupedRow[]> {
  const id = by === "categoria" ? sql`categoria_id` : sql`marca_id`;
  const name = by === "categoria" ? sql`categoria` : sql`marca`;

  return [
    ...(await db.execute<GroupedRow>(sql`
      SELECT ${id} AS id,
             ${name} AS name,
             sum(unidades)::int AS units,
             sum(monto)::text   AS sold
        FROM (${saleLines(range)}) AS lineas
       GROUP BY ${id}, ${name}
      HAVING sum(unidades) <> 0 OR sum(monto) <> 0
       ORDER BY sum(monto) DESC, sum(unidades) DESC, ${name}`)),
  ];
}

export type SoldProduct = GroupedRow & {
  brand: string;
  /** De mayor a menor. */
  colors: { color: string | null; units: number; sold: Money }[];
};

export const RANKING_LIMIT = 10;

/** Un producto que en el período solo tuvo devoluciones no entra. */
export async function bestSellers(
  range: DateRange,
  ranking: Ranking,
  /** `null` es `LIMIT NULL` en Postgres: sin tope. */
  max: number | null = RANKING_LIMIT,
): Promise<SoldProduct[]> {
  const orderBy =
    ranking === "unidades"
      ? sql`sum(unidades) DESC, sum(monto) DESC`
      : sql`sum(monto) DESC, sum(unidades) DESC`;

  return [
    ...(await db.execute<SoldProduct>(sql`
      WITH por_color AS (
             SELECT producto_id, producto, marca, color,
                    sum(unidades) AS unidades, sum(monto) AS monto
               FROM (${saleLines(range)}) AS lineas
              GROUP BY producto_id, producto, marca, color)
      SELECT producto_id         AS id,
             producto            AS name,
             marca               AS brand,
             sum(unidades)::int  AS units,
             sum(monto)::text    AS sold,
             json_agg(json_build_object(
                        'color', color,
                        'units', unidades::int,
                        'sold', monto::text)
                      ORDER BY monto DESC, unidades DESC) AS colors
        FROM por_color
       GROUP BY producto_id, producto, marca
      HAVING sum(unidades) > 0
       ORDER BY ${orderBy}, producto
       LIMIT ${max}`)),
  ];
}

export type ByOrigin = {
  origin: "web" | "manual";
  sold: Money;
  orders: number;
};

/** Las dos filas salen siempre, aunque una esté en cero. */
export async function webVersusManual(range: DateRange): Promise<ByOrigin[]> {
  return [
    ...(await db.execute<ByOrigin>(sql`
      WITH v AS (
             SELECT origin::text AS origen, sum(total) AS monto, count(*)::int AS ordenes
               FROM (${soldOrders(range)}) AS vendidas
              GROUP BY 1),
           d AS (
             SELECT origin::text AS origen, sum(monto) AS monto
               FROM (${returnedLines(range)}) AS dev
              GROUP BY 1)
      SELECT x.origen                                          AS origin,
             (COALESCE(v.monto, 0) - COALESCE(d.monto, 0))::text AS sold,
             COALESCE(v.ordenes, 0)                             AS orders
        FROM (VALUES ('web', 1), ('manual', 2)) AS x(origen, orden)
        LEFT JOIN v ON v.origen = x.origen
        LEFT JOIN d ON d.origen = x.origen
       ORDER BY x.orden`)),
  ];
}
