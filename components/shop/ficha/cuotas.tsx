import {
  OtrasOpcionesDeCuotas,
  type OpcionDeCuotas,
} from "@/components/shop/ficha/cuotas-opciones";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import {
  promotionSource,
  type ProductPromotions,
} from "@/modules/settings/promotions";

/**
 * Una sola promoción a la vista, la que eligió `promotionsForPrice`; el
 * modal con todas aparece solo si hay dos o más (RF-40).
 */
export function CuotasDeLaFicha({
  promociones,
}: {
  promociones: ProductPromotions;
}) {
  const { featured: p, all } = promociones;
  if (!p) return null;

  return (
    <div className="flex flex-col gap-1 pt-1 text-caption text-ink-secondary">
      <p>
        <span className={p.interestFree ? "text-success" : undefined}>
          {p.interestFree ? "Mismo precio en " : null}
          <strong
            className={cn(
              "font-semibold tabular-nums",
              p.interestFree ? null : "text-ink",
            )}
          >
            {p.installments} cuotas de {formatMoney(p.installment)}
          </strong>
        </span>{" "}
        con {promotionSource(p)}
      </p>

      {all.length < 2 ? null : (
        <OtrasOpcionesDeCuotas
          opciones={all.map((o): OpcionDeCuotas => ({
            id: o.id,
            quien: promotionSource(o),
            logoUrl: o.logoUrl,
            cuotas: o.installments,
            cuota: formatMoney(o.installment),
            sinRecargo: o.interestFree,
          }))}
        />
      )}
    </div>
  );
}
