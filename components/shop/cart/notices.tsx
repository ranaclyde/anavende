import { formatMoney } from "@/lib/money";
import type { CartNotice } from "@/modules/cart/review";

/**
 * Lo que cambió en precio y stock (RF-08). Sale una sola vez —la revisión deja
 * el carrito al día— y no frena nada: lo de abajo ya está corregido.
 */
export function CartNotices({ notices }: { notices: CartNotice[] }) {
  return (
    <section
      role="status"
      aria-labelledby="avisos-titulo"
      className="flex flex-col gap-2 rounded-card bg-warning-tint p-4 sm:p-5"
    >
      <h2 id="avisos-titulo" className="text-body font-medium text-ink">
        Tu carrito cambió desde la última vez
      </h2>
      <ul className="flex list-disc flex-col gap-1 pl-5 text-body-sm text-ink">
        {notices.map((notice) => (
          <li key={`${notice.kind}-${notice.variantId}`}>
            {noticeText(notice)}
          </li>
        ))}
      </ul>
    </section>
  );
}

function noticeText(notice: CartNotice): string {
  if (notice.kind === "precio") {
    return `El precio de ${notice.name} pasó de ${formatMoney(notice.before)} a ${formatMoney(notice.now)}.`;
  }
  return notice.remaining === 1
    ? `Queda 1 sola unidad de ${notice.name}: dejamos 1 en tu carrito.`
    : `Quedan ${notice.remaining} unidades de ${notice.name}: ajustamos la cantidad a ${notice.remaining}.`;
}
