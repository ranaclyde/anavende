import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense, ViewTransition } from "react";

import { ItemControls, EmptyCartButton } from "@/components/shop/cart/actions";
import { CartNotices } from "@/components/shop/cart/notices";
import { PAUSE_NOTICE_ID } from "@/components/shop/paused-account-id";
import { Price } from "@/components/shop/price";
import {
  CompleteYourSetup,
  RecommendedSkeleton,
} from "@/components/shop/recommended";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatMoney, type Money } from "@/lib/money";
import { NO_INDEX } from "@/lib/seo";
import { getIdentity, getSession } from "@/lib/session";
import { readCart, type CartItem } from "@/modules/cart/queries";
import { reviewCart } from "@/modules/cart/review";
import { MAX_PER_ITEM } from "@/modules/cart/schemas";
import { imageUrlFor } from "@/modules/media/upload";

export const metadata: Metadata = {
  title: "Tu carrito",
  robots: NO_INDEX,
};

export default async function CartPage() {
  // El proxy solo mira la cookie: la guardia de verdad es esta.
  const session = await getSession();

  if (!session) {
    if (await getIdentity()) redirect("/completar-perfil");
    redirect("/ingresar?volver=/carrito");
  }

  // La revisión primero y la lectura después, no en paralelo: lo que se
  // muestra tiene que ser el carrito ya ajustado.
  const notices = await reviewCart(session.profile.id);
  const cart = await readCart(session.profile.id);

  const inOrder: CartItem[] = [];
  const setAside: CartItem[] = [];
  for (const item of cart.items) {
    (item.status === "no-disponible" ? setAside : inOrder).push(item);
  }

  // La orden es todo o nada (TS §8.3): con algo sin stock o que no se vende
  // adentro, confirmar fallaría siempre.
  const checkoutState: CheckoutState =
    session.profile.closureRequestedAt != null
      ? "pausa"
      : cart.items.length > 0 && cart.items.every((i) => i.status === "vigente")
        ? "si"
        : "quitar";

  return (
    <div className="mx-auto w-full max-w-shop px-4 py-10 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-2 pb-7">
        <h1 className="text-title text-ink">Tu carrito</h1>
        {/* Sin esto, un carrito con total se lee como el paso previo a una tarjeta. */}
        <p className="text-body text-ink-secondary">
          Armá tu pedido y lo coordinamos por WhatsApp. No se cobra nada acá.
        </p>
      </header>

      {cart.items.length === 0 ? (
        <EmptyCart />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-8">
          <div className="flex flex-col gap-6">
            {notices.length > 0 ? <CartNotices notices={notices} /> : null}

            {inOrder.length > 0 ? (
              <ul className="flex flex-col gap-3">
                {inOrder.map((item) => (
                  <CartItemRow key={item.variantId} item={item} />
                ))}
              </ul>
            ) : null}

            {setAside.length > 0 ? (
              <NoLongerAvailable items={setAside} />
            ) : null}
          </div>

          <Summary
            total={cart.total}
            units={cart.units}
            rowCount={cart.items.length}
            checkoutState={checkoutState}
          />
        </div>
      )}

      {/* Con el carrito vacío no hay nada que completar. */}
      {cart.items.length > 0 ? (
        <Suspense fallback={<RecommendedSkeleton blocks={1} />}>
          <CompleteYourSetup
            variants={cart.items.map((i) => i.variantId)}
            userId={session.profile.id}
          />
        </Suspense>
      ) : null}
    </div>
  );
}

/**
 * `<ViewTransition>` anima la salida al quitarlo (`globals.css`, `.renglon`):
 * lo dispara la acción, que refresca la página dentro de una transición.
 */
function CartItemRow({ item }: { item: CartItem }) {
  const isCurrent = item.status === "vigente";
  const isSellable = item.status !== "no-disponible";

  const path = item.colorSlug
    ? `/productos/${item.slug}?color=${item.colorSlug}`
    : `/productos/${item.slug}`;

  const alt =
    `${item.name} ${item.brand}` +
    (item.colorName ? `, ${item.colorName.toLowerCase()}` : "");

  // Nunca por debajo de lo que ya está en el carrito: el stock puede caer
  // entre la revisión y el clic, y el número quedaría imposible de mover.
  const max = Math.max(
    item.quantity,
    Math.min(Math.max(0, item.available), MAX_PER_ITEM),
  );

  return (
    <ViewTransition default="none" update="renglon" exit="renglon-sale">
      <li className="flex gap-4 rounded-card bg-surface p-3 shadow-md sm:p-4">
        <div className="relative size-20 shrink-0 overflow-hidden rounded-image bg-surface-sunken">
          {item.imageKey ? (
            <Image
              src={imageUrlFor(item.imageKey, "thumb")}
              alt={alt}
              fill
              sizes="80px"
              className={
                isSellable
                  ? "object-cover"
                  : "object-cover opacity-50 grayscale"
              }
            />
          ) : null}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="text-caption font-medium tracking-wide text-ink-secondary uppercase">
            {item.brand}
          </p>
          <h3 className="text-body-sm font-medium text-ink">
            {isSellable ? (
              <Link
                href={path}
                className="rounded-pill underline-offset-4 hover:underline"
              >
                {item.name}
              </Link>
            ) : (
              item.name
            )}
          </h3>
          {item.colorName ? (
            <p className="text-caption text-ink-secondary">
              Color: {item.colorName}
            </p>
          ) : null}

          {isSellable ? (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <div className="flex items-end gap-1.5">
                <Price
                  price={item.price}
                  discount={item.discount}
                  finalPrice={item.finalPrice}
                />
                <span className="text-caption text-ink-secondary">c/u</span>
              </div>
              {isCurrent ? null : <Badge tone="danger">Sin stock</Badge>}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <ItemControls
              variantId={item.variantId}
              name={item.name}
              quantity={item.quantity}
              max={max}
              removeOnly={!isCurrent}
            />
            {isCurrent ? (
              <p className="text-body font-medium text-ink tabular-nums">
                <span className="sr-only">Subtotal: </span>
                {formatMoney(item.subtotal)}
              </p>
            ) : (
              <p className="text-body-sm text-ink-secondary">
                {isSellable ? "No suma al total" : "Ya no está a la venta"}
              </p>
            )}
          </div>
        </div>
      </li>
    </ViewTransition>
  );
}

/** No se borra solo: este renglón es el aviso persistente (RF-08). */
function NoLongerAvailable({ items }: { items: CartItem[] }) {
  return (
    <section
      aria-labelledby="no-disponible-titulo"
      className="flex flex-col gap-3"
    >
      <div className="flex flex-col gap-1">
        <h2
          id="no-disponible-titulo"
          className="text-body-lg font-medium text-ink"
        >
          Ya no disponible
        </h2>
        <p className="text-body-sm text-ink-secondary">
          {items.length === 1
            ? "Este producto se dejó de vender, así que no suma al total. Quitalo cuando quieras."
            : "Estos productos se dejaron de vender, así que no suman al total. Quitalos cuando quieras."}
        </p>
      </div>
      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <CartItemRow key={item.variantId} item={item} />
        ))}
      </ul>
    </section>
  );
}

type CheckoutState = "si" | "pausa" | "quitar";

function Summary({
  total,
  units,
  rowCount,
  checkoutState,
}: {
  total: Money;
  units: number;
  rowCount: number;
  checkoutState: CheckoutState;
}) {
  return (
    <section
      aria-labelledby="resumen-titulo"
      className="flex flex-col gap-4 rounded-card bg-surface p-5 shadow-md lg:sticky lg:top-18"
    >
      <h2 id="resumen-titulo" className="text-body-lg font-medium text-ink">
        Resumen
      </h2>

      <div className="flex items-baseline justify-between gap-4 border-t border-border pt-4">
        <p className="text-body text-ink">
          Total{" "}
          <span className="text-body-sm text-ink-secondary">
            ({units} {units === 1 ? "unidad" : "unidades"})
          </span>
        </p>
        <p className="text-heading font-medium text-ink tabular-nums">
          {formatMoney(total)}
        </p>
      </div>

      <p className="text-caption text-ink-secondary">
        El envío no se cobra acá. Entregamos en Viedma, Carmen de Patagones y
        alrededores, o pasás a retirarlo: lo coordinamos por WhatsApp.
      </p>

      <div className="flex flex-col gap-2">
        {checkoutState === "si" ? (
          <Button asChild size="lg" variant="brand" className="w-full">
            <Link href="/checkout">Continuar con el pedido</Link>
          </Button>
        ) : (
          <>
            <Button
              size="lg"
              variant="brand"
              disabled
              aria-describedby={
                checkoutState === "pausa" ? PAUSE_NOTICE_ID : "continuar-motivo"
              }
              className="w-full"
            >
              Continuar con el pedido
            </Button>
            {checkoutState === "quitar" ? (
              <p
                id="continuar-motivo"
                className="text-body-sm text-ink-secondary"
              >
                Para continuar, quitá lo que no tiene stock o ya no está a la
                venta.
              </p>
            ) : null}
          </>
        )}

        <EmptyCartButton rowCount={rowCount} />
      </div>
    </section>
  );
}

/**
 * Copia, clase por clase, de `EmptyState` en `catalog-view.tsx`: si cambia
 * uno, cambia el otro.
 */
function EmptyCart() {
  return (
    <div className="flex flex-col items-center gap-3 rounded-card bg-surface px-6 py-20 text-center shadow-md">
      <h2 className="text-heading text-ink">Todavía no agregaste nada</h2>
      <p className="max-w-prose text-body text-ink-secondary">
        Mirá el catálogo y sumá lo que necesites.
      </p>
      <Button asChild variant="brand" size="lg" className="mt-2">
        <Link href="/productos">Explorar el catálogo</Link>
      </Button>
    </div>
  );
}
