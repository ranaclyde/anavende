import "server-only";

import { after } from "next/server";
import { render } from "react-email";

import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { ShippingAddressSnapshot } from "@/db/schema/orders";
import { sendEmail, type Email } from "@/lib/email/send";
import {
  NewOrder,
  type NoticeItem,
  type NewOrderProps,
} from "@/lib/email/templates/new-order";
import { formatMoney, type Money } from "@/lib/money";
import { deliveryMethod } from "@/modules/orders/delivery";
import { readNotificationEmail } from "@/modules/settings/queries";

/**
 * E4, el aviso de nueva orden a la administradora (RF-30). Va después del
 * COMMIT y nunca lo revierte: todo fallo termina en `false` y un registro,
 * nunca en una excepción que suba al comprador.
 */

/**
 * El `try` es por `after()`, que lanza fuera de una petición: el envoltorio lo
 * convertiría en un error para el comprador con la orden ya creada.
 */
export function notifyInBackground(orderId: string): void {
  try {
    after(() => notifyNewOrder(orderId));
  } catch (e) {
    console.error(`[email] No se pudo agendar el aviso de ${orderId}:`, e);
  }
}

/** `true` si el email salió. */
export async function notifyNewOrder(orderId: string): Promise<boolean> {
  try {
    const email = await buildNotice(orderId);
    if (!email) return false;
    return await sendEmail(email);
  } catch (e) {
    // `sendEmail` ya reporta lo suyo: esto atrapa la lectura y el render.
    console.error(`[email] No se pudo avisar la orden ${orderId}:`, e);
    return false;
  }
}

/** `null` si no hay a quién o qué mandar. */
export async function buildNotice(orderId: string): Promise<Email | null> {
  const data = await noticeData(orderId);
  if (!data) return null;
  const { props, ...envelope } = data;
  return { ...envelope, html: await render(<NewOrder {...props} />) };
}

/**
 * Los datos del aviso sin renderizar. Está separado de `buildNotice` por los
 * tests: corren con la condición `react-server`, donde `render` no funciona
 * (ver `vitest.config.mts`).
 */
export async function noticeData(
  orderId: string,
): Promise<(Omit<Email, "html"> & { props: NewOrderProps }) | null> {
  const [recipient, order] = await Promise.all([
    readNotificationEmail(),
    readNoticeOrder(orderId),
  ]);

  // No es un error: la tienda todavía no se configuró.
  if (!recipient) {
    console.warn(
      `[email] Sin email de avisos configurado: no se avisa la orden ${orderId}.`,
    );
    return null;
  }
  if (!order) return null;

  return {
    to: recipient,
    subject: `Pedido #${order.orderNumber} de ${order.customerName} — ${formatMoney(order.total)}`,
    reference: `orden #${order.orderNumber}`,
    props: {
      site: SITE_URL,
      orderNumber: order.orderNumber,
      customer: order.customerName,
      phone: order.customerPhone,
      email: order.customerEmail,
      items: order.items.map(toNoticeItem),
      total: formatMoney(order.total),
      delivery: deliveryText(order.shippingAddress),
      link: `${SITE_URL}/admin/ordenes/${order.orderNumber}`,
    },
  };
}

/** No el `Host` de la petición: detrás del proxy no siempre es el dominio público. */
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://anavende.com.ar";

type NoticeOrder = {
  orderNumber: number;
  total: Money;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  shippingAddress: ShippingAddressSnapshot | null;
  items: {
    name: string;
    brand: string;
    color: string | null;
    quantity: number;
    unitPrice: Money;
    subtotal: Money;
  }[];
};

/** Sin filtrar por comprador: el `id` viene de la orden que esta petición acaba de crear. */
async function readNoticeOrder(orderId: string): Promise<NoticeOrder | null> {
  const [row] = await db.execute<NoticeOrder>(sql`
    SELECT o.order_number     AS "orderNumber",
           o.total,
           o.customer_name    AS "customerName",
           o.customer_phone   AS "customerPhone",
           o.customer_email   AS "customerEmail",
           o.shipping_address AS "shippingAddress",
           (SELECT coalesce(
                     json_agg(
                       json_build_object(
                         'name',         i.product_name,
                         'brand',          i.brand_name,
                         'color',          i.color_name,
                         'quantity',       i.quantity,
                         'unitPrice', i.unit_price::text,
                         'subtotal',       i.subtotal::text
                       )
                       ORDER BY i.product_name, i.color_name
                     ),
                     '[]'::json)
              FROM order_items i WHERE i.order_id = o.id) AS items
      FROM orders o
     WHERE o.id = ${orderId}`);
  return row ?? null;
}

function toNoticeItem(item: NoticeOrder["items"][number]): NoticeItem {
  return {
    name: item.name,
    brand: item.brand,
    color: item.color,
    quantity: item.quantity,
    unitPrice: formatMoney(item.unitPrice),
    subtotal: formatMoney(item.subtotal),
  };
}

function deliveryText(address: ShippingAddressSnapshot | null): string {
  if (deliveryMethod({ shippingAddress: address }) === "retiro") {
    return "Retira en el punto de entrega";
  }
  const d = address!;
  const parts = [
    `${d.street} ${d.number}`,
    d.apartment,
    d.city,
    d.province,
    d.postalCode,
  ].filter(Boolean);
  return `Envío a ${parts.join(", ")}${d.notes ? ` (${d.notes})` : ""}`;
}
