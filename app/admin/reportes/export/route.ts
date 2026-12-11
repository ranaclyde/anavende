import type { NextRequest } from "next/server";

import { getSession } from "@/lib/session";
import { buildSpreadsheet, fileName } from "@/modules/reports/excel";
import { readPeriod } from "@/modules/reports/period";
import {
  bestSellers,
  periodTotals,
  groupedSales,
  salesOverTime,
  webVersusManual,
} from "@/modules/reports/queries";

/**
 * Exportación de los reportes a `.xlsx` (TS §15). El rol se verifica acá
 * porque el layout del panel no envuelve a un `route.ts`; el resto recibe 404,
 * no 403. Corre en Node porque `write-excel-file/node` usa sus APIs.
 */
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (session?.role !== "admin" || session.profile.isBanned) {
    return new Response("No encontrado.", { status: 404 });
  }

  const period = readPeriod(
    Object.fromEntries(request.nextUrl.searchParams.entries()),
  );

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
    // Todos, no los diez de la pantalla: ver `buildSpreadsheet`.
    bestSellers(period, period.ranking, null),
    groupedSales(period, "categoria"),
    groupedSales(period, "marca"),
    webVersusManual(period),
  ]);

  const file = await buildSpreadsheet({
    period,
    totals,
    previousTotals,
    series,
    products,
    categories,
    brands,
    origins,
    generatedAt: new Date(),
  });

  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName(period)}"`,
      // Que no quede copia de las ventas en ningún intermedio.
      "Cache-Control": "private, no-store",
    },
  });
}
