import { Badge } from "@/components/ui/badge";
import type { OrderStatus } from "@/modules/orders/statuses";
import type { OrderOrigin } from "@/modules/orders/queries-admin";

/**
 * En el panel, los estados se llaman como en la máquina de estados; la tienda
 * los traduce para el comprador («En preparación», «Entregada»).
 */
const STATUSES = {
  activa: { text: "Activa", tone: "info" },
  finalizada: { text: "Finalizada", tone: "success" },
  cancelada: { text: "Cancelada", tone: "neutral" },
} as const satisfies Record<
  OrderStatus,
  { text: string; tone: "info" | "success" | "neutral" }
>;

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const { text, tone } = STATUSES[status];
  return <Badge tone={tone}>{text}</Badge>;
}

/** La misma palabra, para un texto corrido o un `aria-label`. */
export function statusName(status: OrderStatus): string {
  return STATUSES[status].text;
}

/** Sólo se etiqueta la excepción, la manual: «Web» en cada fila sería ruido. */
export function OrderOriginBadge({ origin }: { origin: OrderOrigin }) {
  if (origin === "web") return null;
  return <Badge tone="warning">Manual</Badge>;
}
