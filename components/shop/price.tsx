import { formatMoney, isPositive, type Money } from "@/lib/money";
import { cn } from "@/lib/utils";

/**
 * Precio (DESIGN-REFERENCE §6.7). Formatea solo con `formatMoney`: es la única
 * capa que convierte los montos a número (RN-02).
 */

type Props = {
  /** Precio de lista, antes del descuento. */
  price: Money;
  /** Monto descontado, nunca porcentaje (RN-04b). `"0.00"` si no hay. */
  discount: Money;
  /** `precio − descuento`, columna generada en la base. */
  finalPrice: Money;
  size?: "tarjeta" | "ficha";
  /**
   * Solo para `tarjeta`: el tachado en su propio renglón, reservado aunque no
   * haya oferta, para que los precios de una fila queden a la misma altura.
   */
  stacked?: boolean;
  className?: string;
};

export function Price({
  price,
  discount,
  finalPrice,
  size = "tarjeta",
  stacked = false,
  className,
}: Props) {
  const hasOffer = isPositive(discount);
  const isDetail = size === "ficha";

  if (!isDetail && stacked) {
    return (
      <div className={cn("@container flex min-w-0 flex-col", className)}>
        {hasOffer ? (
          <s className="text-caption text-ink-secondary tabular-nums">
            <span className="sr-only">Antes: </span>
            {formatMoney(price)}
          </s>
        ) : (
          <span aria-hidden className="text-caption">
            &nbsp;
          </span>
        )}
        <p
          className={cn(
            // Contra el ancho de la tarjeta: a 18px, siete cifras no entran en
            // un teléfono de 320px. Así toda la fila queda del mismo tamaño.
            "text-[clamp(0.875rem,13cqi,1.125rem)] leading-[1.45] font-medium tracking-[-0.015em] tabular-nums",
            hasOffer ? "text-brand" : "text-ink",
          )}
        >
          {formatMoney(finalPrice)}
        </p>
      </div>
    );
  }

  if (!isDetail) {
    return (
      <div
        className={cn(
          "flex flex-wrap items-baseline gap-x-2 gap-y-0.5",
          className,
        )}
      >
        {/* `<s>` y no una clase: un lector de pantalla no ve `line-through`. */}
        {hasOffer ? (
          <s className="text-caption text-ink-secondary tabular-nums">
            <span className="sr-only">Antes: </span>
            {formatMoney(price)}
          </s>
        ) : null}

        {/* Precio final. */}
        <p
          className={cn(
            "text-body font-semibold tabular-nums",
            hasOffer ? "text-brand" : "text-ink",
          )}
        >
          {formatMoney(finalPrice)}
        </p>
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col gap-0.5", className)}>
      <p
        className={cn(
          // A mano: no hay token entre `title` y `display`.
          "text-[1.75rem] leading-[1.15] font-medium tracking-[-0.03em] tabular-nums",
          hasOffer ? "text-brand" : "text-ink",
        )}
      >
        {formatMoney(finalPrice)}
      </p>

      {/* Nunca como porcentaje (RN-04b). */}
      {hasOffer ? (
        <s className="text-caption text-ink-secondary tabular-nums">
          <span className="sr-only">Antes: </span>
          {formatMoney(price)}
        </s>
      ) : null}
    </div>
  );
}
