import { Badge } from "@/components/ui/badge";
import type { OrderStatus } from "@/modules/orders/statuses";

/** Los nombres son para quien compró, no los de la base (FUNCTIONAL-SPEC RF-13). */
const STATUSES = {
  activa: { text: "En preparación", tone: "info" },
  finalizada: { text: "Entregada", tone: "success" },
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
