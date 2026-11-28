"use client";

import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { Ban, Check, Share2, ShoppingCart } from "lucide-react";

import { QuantityPicker } from "@/components/shop/quantity-picker";
import { pauseProps, usePausedAccount } from "@/components/shop/paused-account";
import { FavoriteButton } from "@/components/shop/favorite";
import {
  Gallery,
  scrollBehavior,
} from "@/components/shop/product-detail/gallery";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ColorSwatch } from "@/components/ui/color-swatch";
import { WhatsAppIcon } from "@/components/ui/whatsapp-icon";
import { cn } from "@/lib/utils";
import {
  whatsappLink,
  purchaseMessage,
  availabilityMessage,
  type ProductForMessage,
} from "@/lib/whatsapp";
import {
  addToCart,
  rememberPendingPurchase,
  resumePendingPurchase,
} from "@/modules/cart/actions";
import { MAX_PER_ITEM } from "@/modules/cart/schemas";
import type { DetailVariant } from "@/modules/catalog/products/product-detail";

// Una sola isla porque el color cambia imágenes, stock, tope y mensaje de
// WhatsApp. Lo que no depende del color llega como nodo (`encabezado`,
// `informacion`): adentro mandaría al navegador `decimal.js` y el parseador
// de Markdown. `import type` porque `modules/catalog/products/product-detail` es
// `server-only`.

export type DetailProduct = {
  name: string;
  brand: string;
  /** Absoluta y sin consulta: el `?color=` lo agrega el enlace de WhatsApp. */
  url: string;
  /** Relativa y sin consulta: a dónde volver después de ingresar. */
  path: string;
  /** Ya formateado por el servidor, para no traer `decimal.js`. */
  formattedFinalPrice: string;
};

type Props = {
  product: DetailProduct;
  variants: DetailVariant[];
  /** Índice de la variante que pide el `?color=` de la dirección. */
  initialIndex: number;
  /**
   * Sin número no se dibuja ningún botón de WhatsApp: `wa.me/` sin destino
   * abre la aplicación en la nada y parece que falló el sitio.
   */
  whatsapp: string | null;
  /** Sin sesión no hay carrito, y el botón invita a ingresar. */
  signedIn: boolean;
  /**
   * Hay una compra anotada de antes de iniciar sesión. Cuál, vive en la
   * cookie del lado del servidor: la ficha solo sabe si hay que preguntar.
   */
  hasPendingPurchase: boolean;
  /** El favorito es del producto, no del color elegido. */
  favorite: { productId: string; marked: boolean };
  header: ReactNode;
  details: ReactNode;
};

export function PurchasePanel({
  product,
  variants,
  initialIndex,
  whatsapp,
  signedIn,
  hasPendingPurchase,
  favorite,
  header,
  details,
}: Props) {
  // Con la baja pedida no se retoma: la acción la rechazaría.
  const paused = usePausedAccount();
  const resumed = useResumePending(hasPendingPurchase && !paused);
  const [variantIndex, setVariantIndex] = useState(initialIndex);
  const [imageIndex, setImageIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const trackRef = useRef<HTMLUListElement>(null);

  const variant = variants[variantIndex];
  const slug = product.path.split("/")[2];
  const images = variant?.images ?? [];

  // El stock puede ser negativo (RF-24): el comprador no lo tiene que ver.
  const available = Math.max(0, variant?.available ?? 0);
  const outOfStock = available === 0;

  const max = Math.min(available, MAX_PER_ITEM);

  // Se corrige al leerla y no con un efecto, que pintaría un cuadro con una
  // cantidad mayor al stock del color nuevo.
  const validQuantity = Math.min(Math.max(1, quantity), Math.max(1, max));

  const message = {
    name: product.name,
    brand: product.brand,
    color: variant?.colorName ?? null,
    url: variant?.colorSlug
      ? `${product.url}?color=${variant.colorSlug}`
      : product.url,
  };

  const returnTo = variant?.colorSlug
    ? `${product.path}?color=${variant.colorSlug}`
    : product.path;

  /**
   * `history.replaceState` y no una navegación: aun blanda vuelve al servidor
   * y corta la transición de la galería. Y no `pushState`, para que atrás
   * vuelva al catálogo y no recorra colores.
   */
  function chooseColor(i: number) {
    setVariantIndex(i);
    setImageIndex(0);
    trackRef.current?.scrollTo({ left: 0, behavior: "instant" });

    const url = new URL(window.location.href);
    const slug = variants[i]?.colorSlug;
    if (slug) url.searchParams.set("color", slug);
    else url.searchParams.delete("color");
    window.history.replaceState(null, "", url);
  }

  function goToImage(i: number) {
    setImageIndex(i);
    const track = trackRef.current;
    if (track) {
      track.scrollTo({
        left: i * track.clientWidth,
        behavior: scrollBehavior(),
      });
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-12">
      {/*
        Sin `self-start` no hay `sticky`: estirado en la grilla, no tiene
        contra qué pegarse. El `top` es el encabezado fijo más aire.
      */}
      <div className="self-start lg:sticky lg:top-18">
        <Gallery
          images={images}
          index={imageIndex}
          alt={`${product.name} ${product.brand}`}
          color={variant?.colorName ?? null}
          trackRef={trackRef}
          onScroll={setImageIndex}
          onSelect={goToImage}
          transitionSlug={slug}
        />
      </div>

      <div className="flex min-w-0 flex-col">
        {header}

        {variants.length > 0 ? (
          <ColorPicker
            variants={variants}
            selected={variantIndex}
            onSelect={chooseColor}
          />
        ) : null}

        <div className="pt-6">
          {variants.length === 0 ? (
            // No es «sin stock»: es un producto activo sin ningún color cargado.
            <NotYetForSale whatsapp={whatsapp} message={message} />
          ) : outOfStock ? (
            <OutOfStock
              color={variant?.colorName ?? null}
              whatsapp={whatsapp}
              message={message}
              // Por si se quedó sin stock mientras el comprador se registraba.
              notice={<CartResultNotice result={resumed.result} />}
            />
          ) : (
            <InStock
              // Por color, para que el «Listo» no quede puesto al cambiar.
              key={variant.id}
              variantId={variant.id}
              signedIn={signedIn}
              resumed={resumed}
              returnTo={returnTo}
              available={available}
              max={max}
              quantity={validQuantity}
              onQuantityChange={setQuantity}
              whatsapp={whatsapp}
              message={message}
              unitPrice={product.formattedFinalPrice}
            />
          )}
        </div>

        <SecondaryActions
          name={product.name}
          brand={product.brand}
          url={message.url}
          favorite={favorite}
          signedIn={signedIn}
          returnTo={returnTo}
        />

        {details}
      </div>
    </div>
  );
}

type CartResult = { ok: true; inCart: number } | { ok: false; message: string };

type ResumedPurchase = {
  isPending: boolean;
  result: CartResult | null;
  discard: () => void;
};

/**
 * Retoma la compra anotada antes de ingresar. La acción no recibe qué agregar
 * a propósito: sale de la cookie del servidor, no del navegador.
 *
 * Vive en `Compra` y no en el botón porque el botón puede no estar (sin
 * stock), y el intento igual tiene que ocurrir y contarse.
 */
function useResumePending(hasPendingPurchase: boolean): ResumedPurchase {
  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<CartResult | null>(null);
  const requested = useRef(false);

  useEffect(() => {
    if (!hasPendingPurchase || requested.current) return;

    // Un `ref`: React monta dos veces en desarrollo, y dos llamadas leerían la
    // misma cookie antes de que la primera la borre, agregando el doble.
    requested.current = true;

    startTransition(async () => {
      const r = await resumePendingPurchase({});

      if (!r.ok) {
        // Quien vuelve de ingresar no sabe que había algo esperando: primero
        // qué pasó, después por qué.
        setResult({
          ok: false,
          message: `Lo que habías elegido no se pudo agregar. ${r.message}`,
        });
        return;
      }

      // `resumed: false`: otra pestaña se lo llevó antes. No es una falla.
      if (r.data.resumed) {
        setResult({ ok: true, inCart: r.data.quantity });
      }
    });
  }, [hasPendingPurchase]);

  return { isPending, result, discard: () => setResult(null) };
}

/**
 * La región viva existe siempre, vacía hasta que haya algo que decir: un
 * lector de pantalla no anuncia una región que aparece con el texto adentro.
 */
function CartResultNotice({ result }: { result: CartResult | null }) {
  return (
    <>
      <div aria-live="polite">
        {result?.ok ? (
          <p className="flex flex-wrap items-center gap-x-1.5 text-body-sm text-ink-secondary">
            <Check aria-hidden className="size-4" />
            {result.inCart === 1
              ? "Listo, está en tu carrito."
              : `Listo, tenés ${result.inCart} en tu carrito.`}
            <Link
              href="/carrito"
              className="rounded-pill font-medium text-ink underline underline-offset-4"
            >
              Ver carrito
            </Link>
          </p>
        ) : null}
      </div>

      {result && !result.ok ? (
        <p role="alert" className="text-body-sm text-danger">
          {result.message}
        </p>
      ) : null}
    </>
  );
}

/**
 * Un color sin stock se puede elegir a propósito: es lo que da el mensaje de
 * WhatsApp para preguntar si va a haber. Son radios de verdad, escondidos:
 * las flechas y el anuncio de «2 de 4» salen del navegador.
 */
function ColorPicker({
  variants,
  selected,
  onSelect,
}: {
  variants: DetailVariant[];
  selected: number;
  onSelect: (i: number) => void;
}) {
  const current = variants[selected];

  // Sin nada que elegir, el dato se dice igual: si no, no se sabe si hay
  // otros colores o si la ficha se olvidó de contarlo.
  if (variants.length === 1 && !current?.colorName) {
    return (
      <p className="mt-8 text-body-sm text-ink-secondary">
        Color: <span className="font-medium text-ink">Único</span>
      </p>
    );
  }

  return (
    // Margen y no relleno: el `<legend>` se pinta sobre el borde del
    // `<fieldset>` e ignora su `padding-top`.
    <fieldset
      className="mt-8"
      // Con un solo color no hay nada que elegir, y la guía no lo señala.
      data-ayuda={variants.length > 1 ? "elegir-color" : undefined}
    >
      <legend className="text-body-sm text-ink-secondary">
        Color:{" "}
        <span className="font-medium text-ink">
          {current?.colorName ?? "Único"}
        </span>
      </legend>

      {/*
        El `p-1.5` de cada `label` lleva la muestra de 32px al área táctil de
        44; el `-ml-1.5` la devuelve al margen del «Color:».
      */}
      <div className="-ml-1.5 flex flex-wrap gap-1 pt-2">
        {variants.map((v, i) => {
          const soldOut = v.available <= 0;
          return (
            <label
              key={v.colorSlug ?? i}
              className="relative cursor-pointer p-1.5"
              title={
                soldOut ? `${v.colorName ?? "Único"} — sin stock` : undefined
              }
            >
              <input
                type="radio"
                name="color"
                className="peer sr-only"
                checked={i === selected}
                onChange={() => onSelect(i)}
              />
              {/*
                Dos capas: la opacidad va solo en la de adentro, para que no
                destiña el anillo del color elegido.
              */}
              <span
                className={cn(
                  "block rounded-full transition-shadow duration-150",
                  "peer-checked:ring-2 peer-checked:ring-brand peer-checked:ring-offset-2 peer-checked:ring-offset-canvas",
                  "peer-focus-visible:shadow-focus",
                )}
              >
                {v.colorHex ? (
                  <ColorSwatch
                    hex={v.colorHex}
                    hex2={v.colorHex2}
                    className={cn("size-8", soldOut ? "opacity-40" : "")}
                  />
                ) : (
                  <span className="block size-8 rounded-full border border-border" />
                )}
              </span>
              {/* La barra va sobre la muestra: el color se sigue viendo. */}
              {soldOut ? (
                <span
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 left-1/2 h-px w-9 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-ink-secondary"
                />
              ) : null}
              <span className="sr-only">
                {v.colorName ?? "Color único"}
                {soldOut ? ", sin stock" : ""}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function WhatsAppButton({
  href,
  guide,
  children,
}: {
  href: string;
  /** El paso de la ayuda guiada que lo señala. */
  guide?: string;
  children: ReactNode;
}) {
  return (
    <Button
      asChild
      size="lg"
      variant="whatsapp"
      className="w-full"
      data-ayuda={guide}
    >
      <a href={href} target="_blank" rel="noopener noreferrer">
        <WhatsAppIcon className="size-4" />
        {children}
      </a>
    </Button>
  );
}

function InStock({
  variantId,
  signedIn,
  resumed,
  returnTo,
  available,
  max,
  quantity,
  onQuantityChange,
  whatsapp,
  message,
  unitPrice,
}: {
  variantId: string;
  signedIn: boolean;
  resumed: ResumedPurchase;
  returnTo: string;
  available: number;
  max: number;
  quantity: number;
  onQuantityChange: (n: number) => void;
  whatsapp: string | null;
  message: ProductForMessage;
  unitPrice: string;
}) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-4">
        <QuantityPicker
          value={quantity}
          max={max}
          onChange={onQuantityChange}
        />
        {/* Sin color a propósito: es un dato, no una etiqueta de estado. */}
        <p className="flex items-center gap-1.5 text-body-sm text-ink-secondary">
          <Check aria-hidden className="size-4" />
          {available === 1 ? "Queda 1" : `${available} disponibles`}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        {signedIn ? (
          <AddToCartButton
            variantId={variantId}
            quantity={quantity}
            resumed={resumed}
          />
        ) : (
          <SignInToBuy
            variantId={variantId}
            quantity={quantity}
            returnTo={returnTo}
          />
        )}

        {/* Relleno: es la otra forma de comprar, no una acción de apoyo. */}
        {whatsapp ? (
          <WhatsAppButton
            guide="comprar-whatsapp"
            href={whatsappLink(
              whatsapp,
              purchaseMessage(message, quantity, unitPrice),
            )}
          >
            Comprá ya por WhatsApp
          </WhatsAppButton>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Un enlace y no un botón: lleva al ingreso, y anotar la compra es el efecto
 * de costado. La llamada no se espera a propósito: la navegación es blanda y
 * el pedido sigue viajando; si falla, se pierde la nota y no el ingreso.
 */
function SignInToBuy({
  variantId,
  quantity,
  returnTo,
}: {
  variantId: string;
  quantity: number;
  returnTo: string;
}) {
  return (
    <Button
      asChild
      size="lg"
      variant="brand"
      className="w-full"
      data-ayuda="comprar-carrito"
    >
      <Link
        href={`/ingresar?volver=${encodeURIComponent(returnTo)}`}
        onClick={() => {
          void rememberPendingPurchase({ variantId, cantidad: quantity });
        }}
      >
        <ShoppingCart aria-hidden />
        Iniciá sesión para comprar
      </Link>
    </Button>
  );
}

/**
 * Un solo aviso, venga de donde venga: el de la compra retomada y el de un
 * agregado a mano ocupan el mismo lugar. Dos «Listo» apilados se leerían como
 * que se agregó dos veces.
 */
function AddToCartButton({
  variantId,
  quantity,
  resumed,
}: {
  variantId: string;
  quantity: number;
  resumed: ResumedPurchase;
}) {
  const [isPending, startTransition] = useTransition();
  const [ownResult, setOwnResult] = useState<CartResult | null>(null);
  const pause = pauseProps(usePausedAccount());

  function add() {
    setOwnResult(null);
    resumed.discard();

    startTransition(async () => {
      const r = await addToCart({ variantId, cantidad: quantity });
      setOwnResult(
        r.ok
          ? { ok: true, inCart: r.data.quantity }
          : { ok: false, message: r.message },
      );
    });
  }

  return (
    <>
      <Button
        size="lg"
        variant="brand"
        className="w-full"
        data-ayuda="comprar-carrito"
        loading={isPending || resumed.isPending}
        loadingLabel={
          resumed.isPending ? "Retomando tu compra" : "Agregando al carrito"
        }
        onClick={add}
        {...pause}
      >
        <ShoppingCart aria-hidden />
        Agregá al carrito
      </Button>

      <CartResultNotice result={ownResult ?? resumed.result} />
    </>
  );
}

function OutOfStock({
  color,
  whatsapp,
  message,
  notice,
}: {
  color: string | null;
  whatsapp: string | null;
  message: ProductForMessage;
  notice: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4">
      {/* Siempre con texto, no solo el color. */}
      <div>
        <Badge tone="danger">
          <Ban aria-hidden />
          Sin stock{color ? ` en ${color.toLowerCase()}` : ""}
        </Badge>
      </div>

      {notice}

      {whatsapp ? (
        <WhatsAppButton
          href={whatsappLink(whatsapp, availabilityMessage(message))}
        >
          Consultar disponibilidad
        </WhatsAppButton>
      ) : (
        <p className="text-body-sm text-ink-secondary">
          Probá con otro color, o volvé más adelante.
        </p>
      )}
    </div>
  );
}

/** Un producto activo sin ninguna variante activa (RN-05). */
function NotYetForSale({
  whatsapp,
  message,
}: {
  whatsapp: string | null;
  message: ProductForMessage;
}) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-body font-medium text-ink">
        Todavía no está a la venta
      </p>
      <p className="text-body-sm text-ink-secondary">
        Lo estamos cargando. Si te interesa, escribinos y te contamos cuándo
        entra.
      </p>
      {whatsapp ? (
        <WhatsAppButton
          href={whatsappLink(whatsapp, availabilityMessage(message))}
        >
          Consultá por WhatsApp
        </WhatsAppButton>
      ) : null}
    </div>
  );
}

function SecondaryActions({
  name,
  brand,
  url,
  favorite,
  signedIn,
  returnTo,
}: {
  name: string;
  brand: string;
  url: string;
  favorite: { productId: string; marked: boolean };
  signedIn: boolean;
  returnTo: string;
}) {
  const [status, setStatus] = useState<"listo" | "copiado" | "sin-copiar">(
    "listo",
  );

  async function share() {
    const shareData = { title: `${name} — ${brand}`, url };

    // `AbortError` es que la persona cerró la hoja: no cae al portapapeles,
    // que sería copiar algo que decidió no compartir.
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setStatus("copiado");
      window.setTimeout(() => setStatus("listo"), 2000);
    } catch {
      // Pasa de verdad: sin contexto seguro (la tienda por IP de la LAN) no
      // existe `navigator.clipboard`.
      setStatus("sin-copiar");
      window.setTimeout(() => setStatus("listo"), 4000);
    }
  }

  const copied = status === "copiado";

  return (
    <div className="pt-4">
      <div className="flex gap-2">
        <FavoriteButton
          shape="guardar"
          productId={favorite.productId}
          name={name}
          marked={favorite.marked}
          signedIn={signedIn}
          returnTo={returnTo}
        />

        <Button
          variant="secondary"
          size="md"
          onClick={share}
          className="flex-1"
        >
          {copied ? <Check aria-hidden /> : <Share2 aria-hidden />}
          {copied ? "¡Copiado!" : "Compartir"}
        </Button>
      </div>

      {status === "sin-copiar" ? (
        <p className="pt-2 text-caption text-ink-secondary">
          No pudimos copiarlo. El enlace está en la barra de direcciones.
        </p>
      ) : null}

      {/*
        Lo anuncia una región viva: cambiar el nombre accesible del botón con
        foco suena como si hubiera aparecido otro.
      */}
      <p aria-live="polite" className="sr-only">
        {copied ? "Enlace copiado al portapapeles" : ""}
      </p>
    </div>
  );
}
