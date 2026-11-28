/** «2 órdenes y 1 carrito»: por qué algo no se borró y se desactivó (RN-11). */
export function whereIs(orders: number, carts: number): string {
  const parts: string[] = [];
  if (orders > 0) {
    parts.push(orders === 1 ? "1 orden" : `${orders} órdenes`);
  }
  if (carts > 0) {
    parts.push(carts === 1 ? "1 carrito" : `${carts} carritos`);
  }
  return parts.join(" y ");
}
