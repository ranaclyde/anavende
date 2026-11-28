import { compare, installment, isZero, type Money } from "@/lib/money";

// Lógica pura: la consulta no depende del producto, así se pide en paralelo con
// la ficha y esto decide para cada precio.

export type ActivePromotion = {
  id: string;
  methodName: string;
  /** `null` = la promoción es del medio entero. */
  plan: string | null;
  logoUrl: string | null;
  installments: number;
  /** Porcentaje con dos decimales: `"0.00"` = sin interés. */
  surcharge: string;
  minAmount: Money | null;
};

export type ProductPromotion = {
  id: string;
  methodName: string;
  plan: string | null;
  logoUrl: string | null;
  installments: number;
  installment: Money;
  interestFree: boolean;
};

export type ProductPromotions = {
  featured: ProductPromotion | null;
  /** Primero las sin recargo; cada grupo de menos a más cuotas. */
  all: ProductPromotion[];
};

/**
 * Destacada: la de más cuotas sin recargo; si no hay, la de cuota más baja.
 * Los empates los gana la primera, así que `active` tiene que venir en el
 * orden de los medios de pago.
 */
export function promotionsForPrice(
  active: readonly ActivePromotion[],
  finalPrice: Money,
): ProductPromotions {
  const applicable: ProductPromotion[] = [];
  for (const p of active) {
    if (p.minAmount !== null && compare(finalPrice, p.minAmount) < 0) {
      continue;
    }
    applicable.push({
      id: p.id,
      methodName: p.methodName,
      plan: p.plan,
      logoUrl: p.logoUrl,
      installments: p.installments,
      installment: installment(finalPrice, p.surcharge, p.installments),
      interestFree: isZero(p.surcharge),
    });
  }

  let featured: ProductPromotion | null = null;
  for (const p of applicable) {
    if (featured === null || isBetter(p, featured)) featured = p;
  }

  // `toSorted` es estable: lo que empata conserva el orden de los medios.
  const all = applicable.toSorted((a, b) =>
    a.interestFree !== b.interestFree
      ? a.interestFree
        ? -1
        : 1
      : a.installments - b.installments,
  );

  return { featured, all };
}

/** Estricto: en un empate se queda la que estaba. */
function isBetter(a: ProductPromotion, b: ProductPromotion): boolean {
  if (a.interestFree !== b.interestFree) return a.interestFree;
  if (a.interestFree) return a.installments > b.installments;
  return compare(a.installment, b.installment) < 0;
}

/** «NaranjaX» o «Plan Z de NaranjaX». */
export function promotionSource(
  p: Pick<ProductPromotion, "methodName" | "plan">,
): string {
  return p.plan ? `${p.plan} de ${p.methodName}` : p.methodName;
}
