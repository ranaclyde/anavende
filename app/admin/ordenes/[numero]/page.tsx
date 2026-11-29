import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { SectionCard } from "@/components/admin/card";
import { AdminHeader } from "@/components/admin/header";
import { ReturnCard } from "@/components/admin/returns/card";
import {
  OrderStatusBadge,
  OrderOriginBadge,
} from "@/components/admin/orders/status";
import { AddToOrder } from "@/components/admin/orders/add-item";
import { ReturnFromOrder } from "@/components/admin/orders/return";
import { EditRow } from "@/components/admin/orders/edit-item";
import { OrderHistory } from "@/components/admin/orders/history";
import { ResolveOrder } from "@/components/admin/orders/resolve";
import { GuidedHints, type HintStep } from "@/components/ui/guided-hints";
import { Button } from "@/components/ui/button";
import { WhatsAppIcon } from "@/components/ui/whatsapp-icon";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { dateWithTime, shortDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { whatsappLink, messageToBuyer } from "@/lib/whatsapp";
import { deliveryMethod } from "@/modules/orders/delivery";
import {
  readAdminOrder,
  type AdminOrder,
} from "@/modules/orders/queries-admin";
import {
  orderReturns,
  returnedByItem,
  type OrderReturn,
} from "@/modules/returns/queries";
import { requireAdmin } from "@/lib/session";

type Props = { params: Promise<{ numero: string }> };

/**
 * Solo con la orden activa, que es cuando hay acciones. No repite el párrafo
 * de arriba de la tabla sobre el stock.
 */
const ORDER_STEPS: HintStep[] = [
  {
    element: "ajustar-renglon",
    title: "Ajustá cada producto",
    text: "Con + y − cambiás la cantidad, y con el tacho lo sacás de la orden. Antes de confirmar vas a ver cuánto stock se mueve.",
  },
  {
    element: "agregar-a-la-orden",
    title: "¿Te pidió algo más?",
    text: "Buscalo y sumalo. Un producto nuevo entra al precio de hoy; si ya estaba en la orden, se suma a su renglón con el precio que tenía.",
  },
  {
    element: "escribir-al-comprador",
    title: "Avisale los cambios",
    text: "Al comprador no le llega ningún aviso cuando tocás la orden. Escribile desde acá: el mensaje ya sale con el número de la orden.",
  },
  {
    element: "resolver-orden",
    title: "Cuando se resuelve",
    text: "Solo las finalizadas cuentan como ventas en Reportes. Si cancelás, el motivo que escribas lo puede leer el comprador.",
  },
];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { numero: orderNumber } = await params;
  return { title: `Orden #${orderNumber}` };
}

/**
 * Detalle de una orden (RF-21). Cada estado tiene sus acciones: la activa se
 * edita, finaliza o cancela; la finalizada solo admite devoluciones (RF-25);
 * la cancelada no muestra controles.
 */
export default async function AdminOrderPage({ params }: Props) {
  await requireAdmin();

  const { numero: raw } = await params;

  // Sólo dígitos: `parseInt` aceptaría «1043abc» como 1043.
  if (!/^\d{1,9}$/.test(raw)) notFound();

  const orderNumber = Number.parseInt(raw, 10);

  // Las devoluciones se piden siempre y en paralelo, por número: esperar a la
  // orden para filtrarlas sería una cascada.
  const [order, returns] = await Promise.all([
    readAdminOrder(orderNumber),
    orderReturns(orderNumber),
  ]);
  if (!order) notFound();

  // Solo cuentan las devoluciones vigentes: anular libera el cupo (RF-25).
  const returnedQuantities = returnedByItem(returns);
  const returnable = order.items
    .map((item) => ({
      id: item.id,
      name: item.name,
      color: item.color,
      quantity: item.quantity,
      alreadyReturned: returnedQuantities.get(item.id) ?? 0,
      stock: item.stock,
    }))
    .filter((item) => item.quantity > item.alreadyReturned);

  const address = order.shippingAddress;
  const isShipping = deliveryMethod(order) === "envio" && address;

  return (
    <div className="flex flex-col gap-4">
      {/* Volver va al listado sin filtros: el atrás del navegador los conserva. */}
      <AdminHeader
        title={`Orden #${order.orderNumber}`}
        back={{ href: "/admin/ordenes", label: "Órdenes" }}
        badges={
          <>
            <OrderStatusBadge status={order.status} />
            <OrderOriginBadge origin={order.origin} />
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* Siempre está: el teléfono es obligatorio en toda alta (RF-05).
                Secundario porque el de marca es «Finalizar» (§6.3). */}
            <Button asChild variant="secondary" size="sm">
              <a
                href={whatsappLink(
                  order.customerPhone,
                  messageToBuyer(order.orderNumber),
                )}
                target="_blank"
                rel="noopener noreferrer"
                data-ayuda="escribir-al-comprador"
              >
                <WhatsAppIcon className="size-4" />
                Escribirle por WhatsApp
              </a>
            </Button>

            {/* RF-25: solo si queda algo por devolver. */}
            {order.status === "finalizada" && returnable.length > 0 ? (
              <ReturnFromOrder
                orderNumber={order.orderNumber}
                items={returnable}
              />
            ) : null}

            {/* RF-23: solo desde `activa`; de finalizada o cancelada no se sale. */}
            {order.status === "activa" ? (
              <ResolveOrder
                orderNumber={order.orderNumber}
                // Solo lo que usan los diálogos: lo que viaja al cliente se
                // serializa entero.
                items={order.items.map((item) => ({
                  id: item.id,
                  name: item.name,
                  color: item.color,
                  quantity: item.quantity,
                  available: item.available,
                  stock: item.stock,
                }))}
                customerReadsIt={order.account !== null}
              />
            ) : null}

            {/* Al final: la acción que menos pesa. */}
            {order.status === "activa" ? (
              <GuidedHints id="panel-orden" hintSteps={ORDER_STEPS} size="sm" />
            ) : null}
          </div>
        }
      />

      <p className="text-body-sm text-ink-secondary">
        Creada el {dateWithTime(order.createdAt)}
        {order.finalizedAt
          ? // Una manual cargada tarde (RF-24) tiene la venta antes de la
            // carga y a las 12:00 inventadas: se dice solo el día.
            new Date(order.finalizedAt) < new Date(order.createdAt)
            ? ` · venta del ${shortDate(order.finalizedAt)}`
            : ` · finalizada el ${dateWithTime(order.finalizedAt)}`
          : order.cancelledAt
            ? ` · cancelada el ${dateWithTime(order.cancelledAt)}`
            : ""}
      </p>

      {/* Fondo hundido y no punteado: en el panel el punteado dice «soltá
          archivos acá». */}
      {order.status === "activa" ? (
        <p className="rounded-panel-card bg-surface-sunken px-4 py-3 text-body-sm text-ink-secondary">
          Podés ajustar el pedido desde los renglones de abajo: quitar, bajar o
          sumar cantidades y agregar productos. Lo que saques vuelve al stock
          enseguida y lo que sumes se reserva, si hay. Cuando la entregues,
          finalizala: ahí se descuenta el stock de verdad. Ni finalizarla ni
          cancelarla tienen vuelta atrás.
        </p>
      ) : null}

      {/* El DOM sigue la columna del teléfono (pedido, entrega, historial al
          final) para el teclado y el lector; en escritorio la grilla sube el
          historial debajo del pedido. */}
      <div className="flex flex-col gap-4 xl:grid xl:grid-cols-[minmax(0,1fr)_22rem] xl:grid-rows-[auto_1fr] xl:items-start">
        <div className="flex flex-col gap-4 xl:col-start-1 xl:row-start-1">
          <OrderItems order={order} />
          <ReturnsSection returns={returns} />
        </div>

        <div className="flex flex-col gap-4 xl:col-start-2 xl:row-span-2 xl:row-start-1">
          <DetailCard id="comprador" title="Comprador">
            <DetailItem title="A nombre de" value={order.customerName} />
            <DetailItem title="Teléfono" value={order.customerPhone} />
            <DetailItem
              title="Email"
              value={order.customerEmail}
              emptyMessage="Sin email"
            />
            {/* La cuenta puede no ser la persona del pedido (compra para un
                tercero): verlas juntas evita escribirle al que no era. */}
            <DetailItem
              title="Cuenta"
              value={
                order.account
                  ? `${order.account.name} · ${order.account.email}`
                  : null
              }
              emptyMessage="Sin cuenta en la tienda"
            />
          </DetailCard>

          <DetailCard
            id="entrega"
            title={isShipping ? "Envío" : "Entrega"}
            plainText={!isShipping}
          >
            {isShipping ? (
              <>
                <DetailItem title="Recibe" value={address.recipientName} />
                <DetailItem
                  title="Dirección"
                  value={`${address.street} ${address.number}${
                    address.apartment ? `, ${address.apartment}` : ""
                  }`}
                />
                <DetailItem
                  title="Localidad"
                  value={`${address.city}, ${address.province}${
                    address.postalCode ? ` (${address.postalCode})` : ""
                  }`}
                />
                <DetailItem title="Teléfono" value={address.phone} />
                <DetailItem
                  title="Indicaciones"
                  value={address.notes ?? null}
                />
              </>
            ) : (
              <p className="text-body-sm text-ink">
                Retira en el punto de entrega.
              </p>
            )}
          </DetailCard>

          {order.notes ? (
            <DetailCard id="notas" title="Notas" plainText>
              <p className="text-body-sm whitespace-pre-line text-ink">
                {order.notes}
              </p>
            </DetailCard>
          ) : null}
        </div>

        <div className="xl:col-start-1 xl:row-start-2">
          <OrderHistory entries={order.history} />
        </div>
      </div>
    </div>
  );
}

/**
 * Todo sale del snapshot (RN-12), que dice lo que se vendió aunque el producto
 * haya cambiado; por eso no enlaza a su ficha.
 */
function OrderItems({ order }: { order: AdminOrder }) {
  // Solo decide qué se dibuja: la regla (RF-22) la hace cumplir `edit.ts`.
  const isEditable = order.status === "activa";
  const isOnly = order.items.length === 1;

  // Quitar el último renglón cancela la orden (RF-22): se explica acá.
  if (order.items.length === 0) {
    return (
      <section className="rounded-panel-card border border-border bg-surface px-4 py-6 text-center">
        <p className="text-body-sm text-ink-secondary">
          No quedó ningún producto: se quitaron todos y por eso la orden está
          cancelada. El detalle de qué se sacó está en el historial.
        </p>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="items"
      className="overflow-hidden rounded-panel-card border border-border bg-surface"
    >
      <h2 id="items" className="sr-only">
        Ítems de la orden
      </h2>

      {/* Escritorio */}
      <Table className="hidden md:table">
        <TableHeader>
          <TableRow className="hover:bg-surface-sunken">
            {/* El color va debajo del nombre: con su columna, «Producto» no
                entraba al lado de la columna lateral. */}
            <TableHead>Producto</TableHead>
            <TableHead data-align="right" className="w-24">
              Cantidad
            </TableHead>
            <TableHead data-align="right" className="w-32">
              Precio
            </TableHead>
            <TableHead data-align="right" className="w-32">
              Subtotal
            </TableHead>
            {isEditable ? (
              <TableHead className="w-24 text-right">
                <span className="sr-only">Acciones</span>
              </TableHead>
            ) : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {order.items.map((item) => (
            <TableRow key={item.id}>
              <TableCell>
                <div className="flex flex-col gap-0.5">
                  <span className="font-medium text-ink">{item.name}</span>
                  <span className="text-caption text-ink-secondary">
                    {item.brand}
                    {item.color ? ` · ${item.color}` : ""}
                  </span>
                </div>
              </TableCell>
              <TableCell data-align="right">{item.quantity}</TableCell>
              <TableCell data-align="right" className="text-ink-secondary">
                {formatMoney(item.unitPrice)}
              </TableCell>
              <TableCell data-align="right" className="font-medium">
                {formatMoney(item.subtotal)}
              </TableCell>
              {isEditable ? (
                <TableCell className="text-right">
                  <EditRow
                    orderNumber={order.orderNumber}
                    item={item}
                    isOnly={isOnly}
                  />
                </TableCell>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {/* Móvil */}
      <ul className="flex flex-col md:hidden">
        {order.items.map((item) => (
          <li
            key={item.id}
            className="flex flex-col gap-1 border-b border-border p-3 last:border-b-0"
          >
            <span className="text-body-sm font-medium text-ink">
              {item.name}
            </span>
            <span className="text-caption text-ink-secondary">
              {item.brand}
              {item.color ? ` · ${item.color}` : ""}
            </span>
            <div className="flex items-baseline justify-between gap-3 tabular-nums">
              <span className="text-caption text-ink-secondary">
                {item.quantity} × {formatMoney(item.unitPrice)}
              </span>
              <span className="text-body-sm font-medium text-ink">
                {formatMoney(item.subtotal)}
              </span>
            </div>
            {isEditable ? (
              <EditRow
                orderNumber={order.orderNumber}
                item={item}
                isOnly={isOnly}
              />
            ) : null}
          </li>
        ))}
      </ul>

      {/* RF-22: agregar va con los renglones, no en la cabecera. */}
      {isEditable ? <AddToOrder orderNumber={order.orderNumber} /> : null}

      <div className="flex items-baseline justify-between gap-4 border-t border-border bg-surface-sunken px-3 py-3">
        <p className="text-body-sm text-ink">
          Total{" "}
          <span className="text-caption text-ink-secondary">
            ({order.units} {order.units === 1 ? "unidad" : "unidades"} en{" "}
            {order.items.length}{" "}
            {order.items.length === 1 ? "renglón" : "renglones"})
          </span>
        </p>
        <p className="text-body-lg font-medium text-ink tabular-nums">
          {formatMoney(order.total)}
        </p>
      </div>
    </section>
  );
}

function ReturnsSection({ returns }: { returns: OrderReturn[] }) {
  if (returns.length === 0) return null;

  return (
    <section aria-labelledby="devoluciones" className="flex flex-col gap-2">
      <h2 id="devoluciones" className="text-body-sm font-medium text-ink">
        Devoluciones
      </h2>
      <ul className="flex flex-col gap-2">
        {returns.map((returnRow) => (
          <li key={returnRow.id}>
            <ReturnCard returnRow={returnRow} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function DetailCard({
  id,
  title,
  plainText = false,
  children,
}: {
  id: string;
  title: string;
  /** Un párrafo y no rótulos con su dato: va sin `<dl>`, que solo admite esos. */
  plainText?: boolean;
  children: React.ReactNode;
}) {
  return (
    <SectionCard id={id} title={title}>
      {plainText ? (
        children
      ) : (
        <dl className="flex flex-col gap-2.5">{children}</dl>
      )}
    </SectionCard>
  );
}

/** Con `emptyMessage`, lo que falta se dice; sin él, el renglón se omite. */
function DetailItem({
  title,
  value,
  emptyMessage,
}: {
  title: string;
  value: string | null;
  emptyMessage?: string;
}) {
  if (!value && !emptyMessage) return null;

  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-caption text-ink-secondary">{title}</dt>
      <dd
        className={
          value ? "text-body-sm text-ink" : "text-body-sm text-ink-secondary"
        }
      >
        {value ?? emptyMessage}
      </dd>
    </div>
  );
}
