import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { GuidedHints, type HintStep } from "@/components/ui/guided-hints";
import { CancelOrderButton } from "@/components/shop/purchases/cancel";
import { OrderStatusBadge } from "@/components/shop/purchases/status";
import { OrderItemRow } from "@/components/shop/purchases/row";
import { Button } from "@/components/ui/button";
import { WhatsAppIcon } from "@/components/ui/whatsapp-icon";
import { formatMoney } from "@/lib/money";
import { getIdentity, getSession } from "@/lib/session";
import { whatsappLink, orderMessage } from "@/lib/whatsapp";
import { deliveryMethod } from "@/modules/orders/delivery";
import { readCustomerOrder } from "@/modules/orders/queries";
import { readWhatsappNumber } from "@/modules/settings/queries";

type Props = { params: Promise<{ numero: string }> };

// Sin número de WhatsApp configurado el botón no existe y ese paso se saltea.
const DETAIL_STEPS: HintStep[] = [
  {
    element: "seguir-whatsapp",
    title: "Seguimos por WhatsApp",
    text: "Escribinos desde acá: el mensaje ya lleva tu pedido, así no tenés que explicar nada.",
    optional: true,
  },
  {
    element: "cancelar-pedido",
    title: "¿Cambiaste de idea?",
    text: "Mientras esté en preparación lo podés cancelar, sin dar explicaciones. No se te cobra nada.",
  },
];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { numero: orderNumber } = await params;
  return { title: `Pedido #${orderNumber}` };
}

/**
 * No es la pantalla de confirmación (`/orden/[numero]`): comparten los datos y
 * no el tono, y por eso son dos páginas. Cancelar va a la vista, no detrás de
 * un menú: es el derecho de arrepentimiento (RF-23, RF-34). Una orden ajena es
 * un 404, igual que una que no existe.
 */
export default async function PurchaseDetailPage({ params }: Props) {
  const [{ numero: raw }, session] = await Promise.all([params, getSession()]);

  if (!session) {
    if (await getIdentity()) redirect("/completar-perfil");
    redirect(
      `/ingresar?volver=${encodeURIComponent(`/mi-cuenta/compras/${raw}`)}`,
    );
  }

  // Solo dígitos: `parseInt` aceptaría «1043abc» como 1043.
  if (!/^\d{1,9}$/.test(raw)) notFound();
  const orderNumber = Number.parseInt(raw, 10);

  const [order, whatsapp] = await Promise.all([
    readCustomerOrder(session.profile.id, orderNumber),
    readWhatsappNumber(),
  ]);
  if (!order) notFound();

  const address = order.shippingAddress;
  const total = formatMoney(order.total);
  const isActive = order.status === "activa";

  return (
    <section aria-labelledby="titulo" className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-3">
        <Button asChild variant="tertiary" size="sm" className="-ml-3">
          <Link href="/mi-cuenta/compras">
            <ChevronLeft aria-hidden />
            Mis compras
          </Link>
        </Button>
        {/* Solo en preparación: es cuando existen las dos acciones. */}
        {isActive ? (
          <GuidedHints
            id="detalle-compra"
            hintSteps={DETAIL_STEPS}
            className="-mr-2"
          />
        ) : null}
      </div>

      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="titulo" className="text-heading text-ink">
          Pedido #{order.orderNumber}
        </h2>
        <OrderStatusBadge status={order.status} />
      </header>

      {/* Una cancelada dice que el stock volvió: si no, queda la duda de si
          sigue reservado. */}
      <div className="flex flex-col gap-1">
        <p className="text-body text-ink-secondary">
          {order.status === "activa"
            ? "Guardamos el stock hasta coordinar el pago y la entrega."
            : order.status === "finalizada"
              ? "Este pedido ya se entregó."
              : order.cancellation?.byShop
                ? "Cancelamos este pedido y liberamos el stock. No se te cobró nada."
                : "Cancelaste este pedido y liberamos el stock. No se cobró nada."}
        </p>

        {/* Solo hay motivo cuando canceló la tienda: el arrepentimiento no lleva. */}
        {order.cancellation?.reason ? (
          <p className="text-body-sm text-ink-secondary">
            Motivo: {order.cancellation.reason}
          </p>
        ) : null}
      </div>

      <div className="flex w-full flex-col gap-4 rounded-card bg-surface p-5 shadow-md">
        <ul className="flex flex-col gap-3">
          {order.items.map((item) => (
            <OrderItemRow key={item.id} item={item} />
          ))}
        </ul>

        <div className="flex items-baseline justify-between gap-4 border-t border-border pt-4">
          <p className="text-body text-ink">
            Total{" "}
            <span className="text-body-sm text-ink-secondary">
              ({order.units} {order.units === 1 ? "unidad" : "unidades"})
            </span>
          </p>
          <p className="text-heading font-medium text-ink tabular-nums">
            {total}
          </p>
        </div>

        <dl className="flex flex-col gap-3 border-t border-border pt-4">
          <DetailItem title="A nombre de" value={order.customerName} />
          <DetailItem
            title="Entrega"
            value={
              deliveryMethod(order) === "envio" && address
                ? `Envío a ${address.street} ${address.number}${address.apartment ? `, ${address.apartment}` : ""}, ${address.city}, ${address.province}`
                : "Lo retirás en el punto de entrega"
            }
          />
        </dl>
      </div>

      {/* Sobre una entregada o una cancelada no hay nada que hacer desde acá. */}
      {isActive ? (
        <div className="flex flex-col gap-3">
          {whatsapp ? (
            <Button asChild variant="whatsapp" size="lg" className="w-full">
              <a
                data-ayuda="seguir-whatsapp"
                href={whatsappLink(
                  whatsapp,
                  orderMessage(
                    order.orderNumber,
                    order.customerName,
                    order.items,
                    total,
                  ),
                )}
                target="_blank"
                rel="noopener noreferrer"
              >
                <WhatsAppIcon className="size-4" />
                Escribir por WhatsApp
              </a>
            </Button>
          ) : null}

          <CancelOrderButton orderNumber={order.orderNumber} total={total} />
        </div>
      ) : null}
    </section>
  );
}

function DetailItem({ title, value }: { title: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-body-sm text-ink-secondary">{title}</dt>
      <dd className="text-body-sm text-ink">{value}</dd>
    </div>
  );
}
