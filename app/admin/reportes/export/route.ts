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
 * no 403. Corre en Node porque ExcelJS usa sus APIs.
 */
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (session?.role !== "admin" || session.profile.isBanned) {
    return new Response("No encontrado.", { status: 404 });
  }

  const periodo = readPeriod(
    Object.fromEntries(request.nextUrl.searchParams.entries()),
  );

  const [totales, anteriores, serie, productos, categorias, marcas, origenes] =
    await Promise.all([
      periodTotals(periodo),
      periodTotals(periodo.previous),
      salesOverTime(periodo, periodo.grouping),
      // Todos, no los diez de la pantalla: ver `buildSpreadsheet`.
      bestSellers(periodo, periodo.ranking, null),
      groupedSales(periodo, "categoria"),
      groupedSales(periodo, "marca"),
      webVersusManual(periodo),
    ]);

  const archivo = await buildSpreadsheet({
    period: periodo,
    totals: totales,
    previousTotals: anteriores,
    series: serie,
    products: productos,
    categories: categorias,
    brands: marcas,
    origins: origenes,
    generatedAt: new Date(),
  });

  return new Response(new Uint8Array(archivo), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName(periodo)}"`,
      // Que no quede copia de las ventas en ningún intermedio.
      "Cache-Control": "private, no-store",
    },
  });
}
