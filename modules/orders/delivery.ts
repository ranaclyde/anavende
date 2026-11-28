/**
 * La forma de entrega no tiene columna: se deduce de la dirección (con
 * dirección, envío). Es la única lectura de esa regla; nadie repite el `IS NULL`.
 *
 * Sin `server-only`: la pantalla también la usa.
 */

export type DeliveryMethod = "envio" | "retiro";

export function deliveryMethod(order: {
  shippingAddress: object | null;
}): DeliveryMethod {
  return order.shippingAddress ? "envio" : "retiro";
}
