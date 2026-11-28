import { ChevronRight, Plus, Receipt } from "lucide-react";
import Link from "next/link";

import { AdminEmpty } from "@/components/admin/empty";
import {
  OrderStatusBadge,
  OrderOriginBadge,
} from "@/components/admin/orders/status";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { shortDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import {
  hasFilters,
  withoutFilters,
  filtersUrl,
  type OrderFilters,
} from "@/modules/orders/filters-admin";
import type { ListedOrder } from "@/modules/orders/queries-admin";

export function OrderList({
  orders,
  filters,
}: {
  orders: ListedOrder[];
  filters: OrderFilters;
}) {
  if (orders.length === 0) return <NoResults filters={filters} />;

  return (
    <>
      {/* Escritorio */}
      <div className="hidden overflow-hidden rounded-panel-card border border-border bg-surface md:block">
        <Table className="table-fixed">
          <TableHeader>
            <TableRow className="hover:bg-surface-sunken">
              <TableHead className="w-40">Orden</TableHead>
              <TableHead className="w-28">Fecha</TableHead>
              <TableHead>Comprador</TableHead>
              <TableHead data-align="right" className="w-28">
                Unidades
              </TableHead>
              <TableHead data-align="right" className="w-36">
                Total
              </TableHead>
              <TableHead className="w-32">Estado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {orders.map((order) => (
              <TableRow key={order.orderNumber}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/admin/ordenes/${order.orderNumber}`}
                      className="font-medium text-ink hover:text-brand"
                    >
                      #{order.orderNumber}
                    </Link>
                    <OrderOriginBadge origin={order.origin} />
                  </div>
                </TableCell>
                <TableCell className="tabular-nums text-ink-secondary">
                  <DateField iso={order.createdAt} />
                </TableCell>
                <TableCell>
                  <Customer order={order} />
                </TableCell>
                <TableCell data-align="right">{order.units}</TableCell>
                <TableCell data-align="right" className="font-medium">
                  {formatMoney(order.total)}
                </TableCell>
                <TableCell>
                  <OrderStatusBadge status={order.status} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Móvil: la tarjeta entera es el enlace. */}
      <ul className="flex flex-col gap-2 md:hidden">
        {orders.map((order) => (
          <li key={order.orderNumber}>
            <Link
              href={`/admin/ordenes/${order.orderNumber}`}
              className="flex items-center gap-3 rounded-panel-card border border-border bg-surface p-3 transition-colors duration-150 hover:bg-surface-sunken"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-body-sm font-medium text-ink">
                    #{order.orderNumber}
                  </span>
                  <OrderStatusBadge status={order.status} />
                  <OrderOriginBadge origin={order.origin} />
                </div>
                <Customer order={order} />
                <span className="text-caption text-ink-secondary tabular-nums">
                  <DateField iso={order.createdAt} /> · {order.units}{" "}
                  {order.units === 1 ? "unidad" : "unidades"}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <span className="text-body-sm font-medium text-ink tabular-nums">
                  {formatMoney(order.total)}
                </span>
                <ChevronRight
                  aria-hidden
                  className="size-4 text-ink-tertiary"
                />
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

/** El nombre del snapshot, no el de la cuenta (RN-12). */
function Customer({ order }: { order: ListedOrder }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="truncate text-body-sm text-ink">
        {order.customerName}
      </span>
      {order.customerEmail ? (
        <span className="truncate text-caption text-ink-secondary">
          {order.customerEmail}
        </span>
      ) : null}
    </div>
  );
}

/**
 * En el servidor y en la zona del negocio: en el navegador, la hidratación
 * no coincidiría.
 */
function DateField({ iso }: { iso: string }) {
  return <time dateTime={iso}>{shortDate(iso)}</time>;
}

/** Sin resultados (§8): hay órdenes, pero ninguna coincide. */
function NoResults({ filters }: { filters: OrderFilters }) {
  return (
    <AdminEmpty
      title={
        filters.q
          ? `No encontramos ninguna orden para «${filters.q}».`
          : hasFilters(filters)
            ? "Ninguna orden coincide con los filtros."
            : "No hay órdenes en esta solapa."
      }
      action={
        hasFilters(filters) ? (
          <Button asChild variant="secondary" size="sm">
            <Link href={filtersUrl(withoutFilters(filters))}>Limpiar todo</Link>
          </Button>
        ) : null
      }
    >
      {hasFilters(filters)
        ? "Probá con menos filtros, o revisá cómo quedó escrito."
        : null}
    </AdminEmpty>
  );
}

export function NoOrders() {
  return (
    <AdminEmpty
      icon={Receipt}
      title="Todavía no hay ninguna orden."
      action={
        <Button asChild variant="secondary" size="sm">
          <Link href="/admin/ordenes/nueva">
            <Plus aria-hidden />
            Cargar una venta
          </Link>
        </Button>
      }
    >
      Cuando alguien confirme un pedido en la tienda vas a verlo acá, y te va a
      llegar un email con el detalle. Las ventas por WhatsApp o en persona se
      cargan a mano, y también cuentan.
    </AdminEmpty>
  );
}
