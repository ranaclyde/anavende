import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { GuidedHints, type HintStep } from "@/components/ui/guided-hints";
import { OrderStatusBadge } from "@/components/shop/purchases/status";
import { Pagination } from "@/components/ui/pagination";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/money";
import { getIdentity, getSession } from "@/lib/session";
import { PAGE_SIZE } from "@/modules/catalog/products/shop-filters";
import {
  readMyPurchases,
  type PurchaseSummary,
} from "@/modules/orders/queries";

export const metadata: Metadata = { title: "Mis compras" };

const PATH = "/mi-cuenta/compras";

const LIST_STEPS: HintStep[] = [
  {
    element: "compra",
    title: "Todo lo que pediste",
    text: "Tocá un pedido para escribirnos sobre él o, si cambiaste de idea, cancelarlo.",
  },
  {
    element: "estado-compra",
    title: "¿En qué anda?",
    text: "«En preparación» quiere decir que te lo estamos guardando mientras coordinamos. Cuando lo recibís, pasa a «Entregada».",
  },
];

/**
 * Cancelar no está en el listado sino en el detalle: un botón destructivo en
 * cada renglón es el que se toca sin querer.
 */

type Props = {
  searchParams: Promise<{ pagina?: string | string[] }>;
};

function pageUrl(n: number): string {
  return n === 1 ? PATH : `${PATH}?pagina=${n}`;
}

/** Lo que no es un entero positivo vale 1: un `?pagina=x` no es un error. */
function readPage(value: string | string[] | undefined): number {
  const n = Number.parseInt(
    Array.isArray(value) ? (value[0] ?? "") : (value ?? ""),
    10,
  );
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

export default async function MyPurchasesPage({ searchParams }: Props) {
  const [session, query] = await Promise.all([getSession(), searchParams]);

  if (!session) {
    if (await getIdentity()) redirect("/completar-perfil");
    redirect(`/ingresar?volver=${PATH}`);
  }

  const page = readPage(query.pagina);
  const { purchases, total } = await readMyPurchases(session.profile.id, {
    page,
  });
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // Una página que ya no existe (un enlace viejo) lleva a la última que sí.
  if (page > pageCount) redirect(pageUrl(pageCount));

  return (
    <section aria-labelledby="titulo" className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 id="titulo" className="text-heading text-ink">
            Mis compras
          </h2>
          {total > 0 ? (
            <GuidedHints
              id="mis-compras"
              hintSteps={LIST_STEPS}
              className="-mr-2"
            />
          ) : null}
        </div>
        {total > 0 ? (
          <p className="text-body text-ink-secondary">
            Tocá una para ver el detalle. Los precios son los del día que la
            hiciste.
          </p>
        ) : null}
      </header>

      {total === 0 ? (
        <NoPurchases />
      ) : (
        <ul className="flex flex-col gap-3">
          {purchases.map((purchase, i) => (
            <li key={purchase.orderNumber}>
              <PurchaseRow purchase={purchase} isFirst={i === 0} />
            </li>
          ))}
        </ul>
      )}

      <Pagination page={page} pageCount={pageCount} href={pageUrl} />
    </section>
  );
}

/** La tarjeta entera es el enlace: es la única acción y se acierta con el pulgar. */
function PurchaseRow({
  purchase,
  isFirst,
}: {
  purchase: PurchaseSummary;
  /** La que señala la guía. */
  isFirst: boolean;
}) {
  return (
    <Link
      href={`${PATH}/${purchase.orderNumber}`}
      data-ayuda={isFirst ? "compra" : undefined}
      className="flex items-center gap-4 rounded-card bg-surface p-4 shadow-md transition-colors duration-150 hover:bg-surface-sunken"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-body-sm font-medium text-ink">
            Pedido #{purchase.orderNumber}
          </span>
          <span data-ayuda={isFirst ? "estado-compra" : undefined}>
            <OrderStatusBadge status={purchase.status} />
          </span>
        </div>
        <p className="truncate text-body-sm text-ink-secondary">
          {purchase.summary}
        </p>
        <p className="text-caption text-ink-secondary tabular-nums">
          <FormattedDate iso={purchase.createdAt} /> · {purchase.units}{" "}
          {purchase.units === 1 ? "unidad" : "unidades"}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <span className="text-body font-medium text-ink tabular-nums">
          {formatMoney(purchase.total)}
        </span>
        <ChevronRight aria-hidden className="size-4 text-ink-secondary" />
      </div>
    </Link>
  );
}

/**
 * En el servidor a propósito: formateada en el cliente, la hidratación pinta
 * otra cosa y parpadea. La zona horaria del servidor no cambia el día mostrado.
 */
function FormattedDate({ iso }: { iso: string }) {
  const formatted = new Date(iso).toLocaleDateString("es-AR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return <time dateTime={iso}>{formatted}</time>;
}

function NoPurchases() {
  return (
    <div className="flex flex-col items-center gap-3 rounded-card bg-surface px-6 py-16 text-center shadow-md">
      <h3 className="text-heading text-ink">Todavía no compraste nada</h3>
      <p className="max-w-prose text-body text-ink-secondary">
        Cuando confirmes un pedido lo vas a ver acá, con su estado y su detalle.
      </p>
      <Button asChild variant="brand" size="lg" className="mt-2">
        <Link href="/productos">Explorar el catálogo</Link>
      </Button>
    </div>
  );
}
