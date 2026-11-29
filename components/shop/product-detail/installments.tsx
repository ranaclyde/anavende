import {
  OtherInstallmentOptions,
  type InstallmentOption,
} from "@/components/shop/product-detail/installment-options";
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
export function ProductInstallments({
  promotions,
}: {
  promotions: ProductPromotions;
}) {
  const { featured: p, all } = promotions;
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
        <OtherInstallmentOptions
          options={all.map((o): InstallmentOption => ({
            id: o.id,
            source: promotionSource(o),
            logoUrl: o.logoUrl,
            installments: o.installments,
            installment: formatMoney(o.installment),
            interestFree: o.interestFree,
          }))}
        />
      )}
    </div>
  );
}
