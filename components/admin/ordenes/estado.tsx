import { Badge } from "@/components/ui/badge";
import type { OrderStatus } from "@/modules/orders/statuses";
import type { OrderOrigin } from "@/modules/orders/queries-admin";

/**
 * En el panel, los estados se llaman como en la máquina de estados; la tienda
 * los traduce para el comprador («En preparación», «Entregada»).
 */
const ESTADOS = {
  activa: { texto: "Activa", tono: "info" },
  finalizada: { texto: "Finalizada", tono: "success" },
  cancelada: { texto: "Cancelada", tono: "neutral" },
} as const satisfies Record<
  OrderStatus,
  { texto: string; tono: "info" | "success" | "neutral" }
>;

export function EstadoDeLaOrden({ estado }: { estado: OrderStatus }) {
  const { texto, tono } = ESTADOS[estado];
  return <Badge tone={tono}>{texto}</Badge>;
}

/** La misma palabra, para un texto corrido o un `aria-label`. */
export function nombreDelEstado(estado: OrderStatus): string {
  return ESTADOS[estado].texto;
}

/** Sólo se etiqueta la excepción, la manual: «Web» en cada fila sería ruido. */
export function OrigenDeLaOrden({ origen }: { origen: OrderOrigin }) {
  if (origen === "web") return null;
  return <Badge tone="warning">Manual</Badge>;
}
