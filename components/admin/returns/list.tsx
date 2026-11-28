import { Undo2 } from "lucide-react";
import Link from "next/link";

import { AdminEmpty } from "@/components/admin/empty";
import { ReturnCard } from "@/components/admin/returns/card";
import { Button } from "@/components/ui/button";
import { EMPTY_FILTERS, filtersUrl } from "@/modules/returns/filters";
import type { ListedReturn } from "@/modules/returns/queries";

export function ReturnList({ returns }: { returns: ListedReturn[] }) {
  if (returns.length === 0) return <NoResults />;

  return (
    <ul className="flex flex-col gap-3">
      {returns.map((returnRow) => (
        <li key={returnRow.id}>
          <ReturnCard
            returnRow={returnRow}
            order={{
              orderNumber: returnRow.orderNumber,
              customerName: returnRow.customerName,
            }}
          />
        </li>
      ))}
    </ul>
  );
}

/** Sin resultados (§8): hay devoluciones, pero ninguna con estos filtros. */
function NoResults() {
  return (
    <AdminEmpty
      title="Ninguna devolución coincide con los filtros."
      action={
        <Button asChild variant="secondary" size="sm">
          <Link href={filtersUrl(EMPTY_FILTERS)}>Limpiar todo</Link>
        </Button>
      }
    >
      Probá con un rango de fechas más ancho.
    </AdminEmpty>
  );
}

/**
 * Vacío de verdad (§8). Sugiere las órdenes finalizadas porque una devolución
 * empieza en la orden; por eso tampoco hay botón de «nueva».
 */
export function NoReturns() {
  return (
    <AdminEmpty
      icon={Undo2}
      title="Todavía no registraste ninguna devolución."
      action={
        <Button asChild variant="secondary" size="sm">
          <Link href="/admin/ordenes?estado=finalizadas">
            Ver las órdenes finalizadas
          </Link>
        </Button>
      }
    >
      Se registran desde la orden que se devuelve, y solo sobre órdenes
      finalizadas: abrí la orden y usá «Registrar devolución». Ahí elegís qué
      productos vuelven y cuáles vuelven al stock.
    </AdminEmpty>
  );
}
