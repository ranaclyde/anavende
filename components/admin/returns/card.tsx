import Link from "next/link";

import { VoidReturn } from "@/components/admin/returns/void";
import { Badge } from "@/components/ui/badge";
import { dateWithTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { OrderReturn, ReturnedItem } from "@/modules/returns/queries";

/**
 * Tarjeta y no fila, también en escritorio: una devolución tiene un número
 * variable de renglones, y eso en una celda es una lista dentro de una tabla.
 */
export function ReturnCard({
  returnRow,
  order,
}: {
  returnRow: OrderReturn;
  /** En el listado general; en el detalle de la orden se omite. */
  order?: { orderNumber: number; customerName: string };
}) {
  const voided = returnRow.status === "anulada";

  return (
    <article
      className={`flex flex-col gap-3 rounded-panel-card border border-border p-4 ${
        // La anulada retrocede por superficie, no por `opacity` (DR §3.1).
        voided ? "bg-surface-sunken" : "bg-surface"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            {order ? (
              <Link
                href={`/admin/ordenes/${order.orderNumber}`}
                data-ayuda="orden-de-la-devolucion"
                className="text-body-sm font-medium text-ink hover:text-brand"
              >
                Orden #{order.orderNumber}
              </Link>
            ) : (
              <span className="text-body-sm font-medium text-ink">
                {returnRow.units === 1
                  ? "1 unidad devuelta"
                  : `${returnRow.units} unidades devueltas`}
              </span>
            )}
            {voided ? <Badge tone="neutral">Anulada</Badge> : null}
          </div>

          <p className="text-caption text-ink-secondary">
            {order ? `${order.customerName} · ` : ""}
            <time dateTime={returnRow.createdAt}>
              {dateWithTime(returnRow.createdAt)}
            </time>
            {returnRow.author ? ` · ${returnRow.author}` : ""}
          </p>
        </div>

        <div className="flex flex-col items-end gap-1">
          <span className="text-body-sm font-medium text-ink tabular-nums">
            {formatMoney(returnRow.amount)}
          </span>
          {order ? (
            <span className="text-caption text-ink-secondary tabular-nums">
              {returnRow.units} {returnRow.units === 1 ? "unidad" : "unidades"}
            </span>
          ) : null}
        </div>
      </div>

      <ul className="flex flex-col gap-1.5">
        {returnRow.items.map((item) => (
          <Row key={item.orderItemId} item={item} />
        ))}
      </ul>

      <p className="text-body-sm text-ink-secondary">
        <span className="text-ink-secondary">Motivo: </span>
        {returnRow.reason}
      </p>

      {voided ? (
        <p className="rounded-panel-control bg-surface-sunken px-3 py-2 text-caption text-ink-secondary">
          Anulada
          {returnRow.voidedAt ? (
            <>
              {" el "}
              <time dateTime={returnRow.voidedAt}>
                {dateWithTime(returnRow.voidedAt)}
              </time>
            </>
          ) : null}
          {returnRow.voidReason ? `: ${returnRow.voidReason}` : ""}. Lo que
          había repuesto volvió a salir del stock y estas unidades se pueden
          devolver de nuevo.
        </p>
      ) : (
        // `self-end`: la guía resalta esta caja, que mide lo que el botón.
        <div data-ayuda="anular-devolucion" className="self-end">
          <VoidReturn
            returnId={returnRow.id}
            restocked={returnRow.items
              .filter((item) => item.restocks)
              .map((item) => ({
                name: describe(item),
                quantity: item.quantity,
              }))}
          />
        </div>
      )}
    </article>
  );
}

function describe(item: ReturnedItem): string {
  return item.color ? `${item.name} (${item.color.toLowerCase()})` : item.name;
}

/** Dice siempre qué pasó con el stock: es lo único que lo explica después. */
function Row({ item }: { item: ReturnedItem }) {
  return (
    <li className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-body-sm">
      <span className="text-ink tabular-nums">
        {item.quantity} × {describe(item)}
      </span>
      <Badge
        tone={item.restocks ? "success" : "warning"}
        data-ayuda="stock-de-la-devolucion"
      >
        {item.restocks ? "Volvió al stock" : "No volvió al stock"}
      </Badge>
      {item.reason ? (
        <span className="text-caption text-ink-secondary">{item.reason}</span>
      ) : null}
    </li>
  );
}
