import { randomUUID } from "node:crypto";

import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";

import { GuidedHints, type HintStep } from "@/components/ui/guided-hints";
import { CartNotices } from "@/components/shop/cart/notices";
import { Checkout } from "@/components/shop/checkout/checkout";
import { formatMoney, type Money } from "@/lib/money";
import { NO_INDEX } from "@/lib/seo";
import { getSession } from "@/lib/session";
import { localPhone } from "@/lib/phone";
import { readCart, type CartItem } from "@/modules/cart/queries";
import { reviewCart } from "@/modules/cart/review";
import { imageUrlFor } from "@/modules/media/upload";
import { listShopPaymentMethods } from "@/modules/settings/queries";
import { MAX_ADDRESSES } from "@/modules/users/addresses/constants";
import { listAddresses } from "@/modules/users/addresses/operations";

export const metadata: Metadata = {
  title: "Confirmá tu pedido",
  robots: NO_INDEX,
};

// Los medios de pago son opcionales: sin ninguno cargado la sección no existe.
const CHECKOUT_STEPS: HintStep[] = [
  {
    element: "entrega",
    title: "¿Envío o retiro?",
    text: "Te recomendamos retirarlo: ahí mismo podés probarlo. Si preferís, te lo enviamos por mensajería y el envío lo pagás al recibirlo.",
  },
  {
    element: "pagos",
    title: "¿Con qué pagás?",
    text: "Para que vayas viendo cuál te queda más cómodo. Lo elegís cuando coordinamos.",
    optional: true,
  },
  {
    element: "confirmar-pedido",
    title: "Último paso",
    text: "Al confirmar te guardamos lo que elegiste y le avisamos a la vendedora. Después seguimos por WhatsApp.",
  },
];

/**
 * Con el carrito fuera de regla, o la baja pedida, vuelve al carrito: es la
 * pantalla que sabe explicar cada caso. Un precio que cambia después de abrir
 * lo ataja la creación de la orden (TS §8.4). La clave de idempotencia es una
 * por cada vez que se arma la página: un doble clic devuelve la misma orden.
 */
export default async function CheckoutPage() {
  const session = await getSession();

  if (!session) {
    redirect("/ingresar?volver=/checkout");
  }

  const { profile, identity } = session;
  if (profile.closureRequestedAt != null) redirect("/carrito");

  // La revisión va antes de leer el carrito: lo que se muestra tiene que ser
  // lo ya ajustado.
  const [notices, addresses, paymentMethods] = await Promise.all([
    reviewCart(profile.id),
    listAddresses(profile.id),
    listShopPaymentMethods(),
  ]);
  const cart = await readCart(profile.id);

  if (
    cart.items.length === 0 ||
    cart.items.some((i) => i.status !== "vigente")
  ) {
    redirect("/carrito");
  }

  return (
    <div className="mx-auto w-full max-w-shop px-4 py-10 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-2 pb-7">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h1 className="text-title text-ink">Confirmá tu pedido</h1>
          <GuidedHints
            id="checkout"
            hintSteps={CHECKOUT_STEPS}
            className="-mr-2"
          />
        </div>
        <p className="text-body text-ink-secondary">
          Revisá tus datos y cómo lo recibís. No se cobra nada acá: el pago lo
          coordinamos por WhatsApp.
        </p>
      </header>

      {notices.length > 0 ? (
        <div className="pb-6">
          <CartNotices notices={notices} />
        </div>
      ) : null}

      <Checkout
        idempotencyKey={randomUUID()}
        email={identity.email ?? profile.email}
        emailVerified={identity.emailVerified}
        initialName={profile.fullName}
        initialPhone={localPhone(profile.phone)}
        offerSavePhone={profile.phone == null}
        addresses={addresses.map((d) => ({
          id: d.id,
          name: d.label,
          detail:
            `${d.street} ${d.number}` +
            (d.apartment ? `, ${d.apartment}` : "") +
            ` · ${d.city} · Recibe ${d.recipientName}`,
        }))}
        maxReached={addresses.length >= MAX_ADDRESSES}
        newAddress={{
          label: "",
          recipientName: profile.fullName,
          phone: localPhone(profile.phone),
          street: "",
          number: "",
          apartment: "",
          locality: "",
          otherLocality: "",
          otherProvince: "",
          notes: "",
        }}
        expected={cart.items.map((i) => ({
          variantId: i.variantId,
          unitPrice: i.finalPrice,
          quantity: i.quantity,
        }))}
        paymentMethods={paymentMethods.map((m) => ({ id: m.id, name: m.name }))}
        summary={
          <Summary items={cart.items} total={cart.total} units={cart.units} />
        }
      />
    </div>
  );
}

/**
 * Se dibuja en el servidor y entra armado al formulario: los montos no se
 * suman en el navegador (§7.1).
 */
function Summary({
  items,
  total,
  units,
}: {
  items: CartItem[];
  total: Money;
  units: number;
}) {
  return (
    <>
      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <li key={item.variantId} className="flex gap-3">
            <div className="relative size-16 shrink-0 overflow-hidden rounded-image bg-surface-sunken">
              {item.imageKey ? (
                <Image
                  src={imageUrlFor(item.imageKey, "thumb")}
                  alt=""
                  fill
                  sizes="64px"
                  className="object-cover"
                />
              ) : null}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <p className="text-body-sm font-medium text-ink">{item.name}</p>
              <p className="text-caption text-ink-secondary tabular-nums">
                {item.colorName ? `${item.colorName} · ` : ""}
                {item.quantity} × {formatMoney(item.finalPrice)}
              </p>
            </div>
            <p className="text-body-sm font-medium text-ink tabular-nums">
              {formatMoney(item.subtotal)}
            </p>
          </li>
        ))}
      </ul>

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
        No incluye el envío: si lo elegís, lo pagás a la mensajería al
        recibirlo.
      </p>
    </>
  );
}
