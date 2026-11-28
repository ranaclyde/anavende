import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChevronRight, RotateCcw } from "lucide-react";

import { StructuredData } from "@/components/seo/structured-data";
import { GuidedHints, type HintStep } from "@/components/ui/guided-hints";
import { PurchasePanel } from "@/components/shop/product-detail/purchase";
import { ProductInstallments } from "@/components/shop/product-detail/installments";
import { ProductDescription } from "@/components/shop/product-detail/description";
import {
  RecommendedSkeleton,
  RecommendedProducts,
} from "@/components/shop/recommended";
import { RecentlyViewed } from "@/components/shop/recently-viewed";
import { RecordView } from "@/components/shop/recently-viewed-client";
import { Price } from "@/components/shop/price";
import { Sku } from "@/components/shop/product-detail/sku";
import { Button } from "@/components/ui/button";
import { breadcrumbsJsonLd, productJsonLd } from "@/lib/structured-data";
import { formatMoney } from "@/lib/money";
import {
  OPEN_GRAPH_BASE,
  metaDescription,
  absoluteUrl,
  DELIVERY_AREA,
} from "@/lib/seo";
import { getSession } from "@/lib/session";
import { TOUCH_AREA, cn } from "@/lib/utils";
import { peek } from "@/modules/cart/pending";
import { categoryUrl } from "@/modules/catalog/products/shop-filters";
import {
  readProductDetail,
  initialVariant,
  type ProductDetail,
} from "@/modules/catalog/products/product-detail";
import { isFavorite } from "@/modules/users/favorites/queries";
import { promotionsForPrice } from "@/modules/settings/promotions";
import {
  readWhatsappNumber,
  readActivePromotions,
} from "@/modules/settings/queries";

/**
 * Lo que cambia con el color vive en una isla de cliente (`PurchasePanel`); lo demás
 * se pinta en el servidor y le entra como nodo. El precio llega formateado:
 * hacerlo en el navegador mandaría `decimal.js` entero.
 */

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ color?: string | string[] }>;
};

/** `?color=a&color=b` llega como arreglo y no debe fallar. */
function firstColor(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Todas y en WEBP, al revés que Open Graph, y no es una inconsistencia: Google
 * lee WEBP y aprovecha varias; la vista previa de un chat muestra una y no
 * decodifica WEBP.
 */
function structuredPhotos(productDetail: ProductDetail): string[] {
  const withPhotos = productDetail.variants.find((v) => v.images.length > 0);
  return (withPhotos?.images ?? []).map((i) => i.large);
}

/**
 * Para Open Graph: una sola, en `-og.jpg` (WhatsApp no dibuja WEBP), y la de la
 * primera variante con fotos y no la del `?color=`, porque el canónico no lo
 * lleva y la vista previa tiene que ser siempre la misma. Puede venir vacía:
 * el producto y las fotos se cargan en dos pasos.
 */
function ogPhotos(
  productDetail: ProductDetail,
): { url: string; alt: string; width: number; height: number }[] {
  const photo = productDetail.variants.find((v) => v.images.length > 0)
    ?.images[0];

  if (!photo) return [];

  return [
    {
      url: photo.og,
      // El texto alternativo lo escribe la vendedora y puede no estar.
      alt: photo.alt ?? `${productDetail.name} — ${productDetail.brand}`,
      // El lienzo es fijo (SIZES.og). Sin las medidas, algunos clientes se
      // caen a la miniatura chica antes que bajar la imagen para averiguarlas.
      width: 1200,
      height: 630,
    },
  ];
}

/**
 * El `canonical` no lleva `?color=`: cada color es una vista del mismo
 * producto. El precio va solo en la descripción de Open Graph (WhatsApp no
 * muestra otra cosa); en Google lo pone el dato estructurado. Ojo: WhatsApp
 * guarda la tarjeta la primera vez y no la vuelve a pedir, así que un mensaje
 * viejo puede mostrar un precio viejo.
 *
 * `readProductDetail` está en `cache()`: esta consulta y la de la página son la misma.
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const productDetail = await readProductDetail(slug);

  // Un 404 no se indexa por definición, pero el título se ve en la pestaña.
  if (!productDetail) return { title: "Producto no encontrado" };

  const path = `/productos/${productDetail.slug}`;
  const title = `${productDetail.name} — ${productDetail.brand}`;
  const description =
    metaDescription(productDetail.descriptionText) ||
    `${productDetail.name} de ${productDetail.brand}. ${DELIVERY_AREA}`;
  const withPrice = `${formatMoney(productDetail.finalPrice)} · ${description}`;
  const photos = ogPhotos(productDetail);

  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      ...OPEN_GRAPH_BASE,
      url: path,
      title,
      description: withPrice,
      // Sin fotos queda la tarjeta de la marca de `OPEN_GRAPH_BASE`.
      ...(photos.length > 0 ? { images: photos } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: withPrice,
      ...(photos.length > 0 ? { images: photos } : {}),
    },
  };
}

export default async function ProductDetailPage({
  params,
  searchParams,
}: Props) {
  const { slug } = await params;

  // La sesión entera, con perfil, y no solo la identidad: las acciones de los
  // botones exigen perfil, y con la identidad sola quien no completó el perfil
  // veía «Agregá al carrito» y recibía «Necesitás iniciar sesión». No cuesta
  // otra ida: el layout ya la pidió y `getSession` está en `cache()`.
  const [productDetail, whatsapp, query, session, activePromotions] =
    await Promise.all([
      readProductDetail(slug),
      readWhatsappNumber(),
      searchParams,
      getSession(),
      readActivePromotions(),
    ]);
  const identity = session?.identity ?? null;

  // Un producto inactivo da el mismo 404 que uno que nunca existió (RN-05).
  if (!productDetail) notFound();

  // La compra pendiente de ingresar: sin perfil la nota sigue esperando. Solo
  // se mira, no se toma: un Server Component puede leer cookies pero no
  // borrarlas, así que la consume la acción. Es una sola y global: si es de
  // otro producto, se queda para cuando vuelva a esa ficha.
  const [pendingPurchase, isSaved] = identity
    ? await Promise.all([peek(), isFavorite(identity.userId, productDetail.id)])
    : [null, false];
  const pendingIndex = pendingPurchase
    ? productDetail.variants.findIndex(
        (v) => v.id === pendingPurchase.variantId,
      )
    : -1;

  const color = firstColor(query.color);

  // El color de la dirección manda; la variante pendiente es el respaldo para
  // cuando el enlace del email llega con la consulta comida.
  const initialIndex =
    !color && pendingIndex !== -1
      ? pendingIndex
      : initialVariant(productDetail.variants, color);

  return (
    <div className="group/ficha mx-auto w-full max-w-shop px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      {/* Lo mismo de la pantalla, en schema.org. */}
      <StructuredData
        data={[
          productJsonLd(productDetail, structuredPhotos(productDetail)),
          breadcrumbsJsonLd(productDetail),
        ]}
      />

      {/* A la altura de las migas: al pie no la encontraba nadie. */}
      <div className="flex items-center justify-between gap-4 pb-6">
        <Breadcrumbs
          category={productDetail.category}
          categorySlug={productDetail.categorySlug}
        />
        <GuidedHints
          id="ficha"
          hintSteps={productDetailSteps(identity !== null)}
          // Con CSS y no con el stock del servidor: el stock depende del color
          // elegido en el navegador, y sin el botón del carrito la guía no arranca.
          className="-my-2 -mr-2 hidden shrink-0 group-has-[[data-ayuda=comprar-carrito]]/ficha:inline-flex"
        />
      </div>

      {/*
        `header` y `details` llevan `key` porque `PurchasePanel` los pone en
        la misma lista que sus hijos; sin ella React avisa en algunas fichas.
      */}
      <PurchasePanel
        product={{
          name: productDetail.name,
          brand: productDetail.brand,
          // Absoluta: viaja adentro de un mensaje de WhatsApp.
          url: absoluteUrl(`/productos/${productDetail.slug}`),
          path: `/productos/${productDetail.slug}`,
          formattedFinalPrice: formatMoney(productDetail.finalPrice),
        }}
        variants={productDetail.variants}
        initialIndex={Math.max(0, initialIndex)}
        whatsapp={whatsapp}
        signedIn={identity !== null}
        hasPendingPurchase={pendingIndex !== -1}
        favorite={{ productId: productDetail.id, marked: isSaved }}
        header={
          <header key="encabezado" className="flex flex-col gap-2">
            {/* Sin versalitas: en mayúsculas parecía más importante que el nombre. */}
            <p className="-mb-1 text-caption text-ink-secondary">
              {productDetail.brand}
            </p>
            {/* De este `h1` sale que «Descripción» sea `h2` y su subtítulo `h3`. */}
            <h1 className="text-title text-ink">{productDetail.name}</h1>
            {/* Entre el nombre y el precio. */}
            {productDetail.sku ? <Sku sku={productDetail.sku} /> : null}
            <Price
              className="pt-2"
              size="ficha"
              price={productDetail.price}
              discount={productDetail.discount}
              finalPrice={productDetail.finalPrice}
            />
            {/* Debajo del precio, porque divide ese número. */}
            <ProductInstallments
              promotions={promotionsForPrice(
                activePromotions,
                productDetail.finalPrice,
              )}
            />
            <ProductCondition />
          </header>
        }
        details={
          <Information
            key="informacion"
            description={productDetail.description}
          />
        }
      />

      <Suspense fallback={<RecommendedSkeleton />}>
        <RecommendedProducts
          productId={productDetail.id}
          returnPath={`/productos/${productDetail.slug}`}
          category={{
            slug: productDetail.categorySlug,
            name: productDetail.category,
          }}
          userId={identity?.userId ?? null}
        />
      </Suspense>

      {/* La ficha se anota en el historial y muestra el resto. */}
      <RecordView productId={productDetail.id} />
      <Suspense fallback={null}>
        <RecentlyViewed
          exclude={productDetail.id}
          returnPath={`/productos/${productDetail.slug}`}
          className="mt-16"
        />
      </Suspense>
    </div>
  );
}

function Breadcrumbs({
  category,
  categorySlug,
}: {
  category: string;
  categorySlug: string;
}) {
  return (
    <nav aria-label="Miga de pan">
      <ol className="flex flex-wrap items-center gap-1 text-body-sm text-ink-secondary">
        <li>
          {/* La zona sensible se estira a 44px sin tocar el dibujo (§9). */}
          <Link
            href="/productos"
            className={cn("relative rounded-pill hover:text-ink", TOUCH_AREA)}
          >
            Productos
          </Link>
        </li>
        <li aria-hidden className="text-ink-tertiary">
          <ChevronRight className="size-4" />
        </li>
        <li>
          <Link
            href={categoryUrl(categorySlug)}
            className={cn("relative rounded-pill hover:text-ink", TOUCH_AREA)}
          >
            {category}
          </Link>
        </li>
      </ol>
    </nav>
  );
}

function Information({ description }: { description: string }) {
  // Mismo aire arriba y abajo de la línea: los bloques de adentro no traen
  // margen propio y los separa el `gap`.
  return (
    <div className="mt-8 flex flex-col gap-10 border-t border-border pt-8">
      <ProductDescription markdown={description} />
      <WhatHappensNext />
    </div>
  );
}

function ProductCondition() {
  return (
    <ul className="flex flex-col gap-1.5 pt-2 text-body-sm text-ink-secondary">
      <li>
        <strong className="font-semibold text-ink">Producto nuevo</strong>, en
        su caja original.
      </li>
      <li>Entrega en Viedma, Carmen de Patagones y alrededores.</li>
    </ul>
  );
}

const NEXT_STEPS = [
  "Armás el pedido y lo mandás como orden de compra, o nos escribís directo por WhatsApp.",
  "Te confirmamos stock, precio final y forma de pago.",
  "Coordinamos la entrega en Viedma, Carmen de Patagones y alrededores, o pasás a retirarlo.",
];

/** Solo arranca con stock: el botón del carrito es el paso obligatorio. */
function productDetailSteps(signedIn: boolean): HintStep[] {
  return [
    {
      element: "elegir-color",
      title: "Elegí tu color",
      text: "Cada color tiene sus propias fotos y su stock, así ves exactamente lo que te llevás.",
      optional: true,
    },
    signedIn
      ? {
          element: "comprar-carrito",
          title: "Sumalo al carrito",
          text: "Juntá todo lo que quieras y, cuando confirmes el pedido, te lo guardamos.",
        }
      : {
          element: "comprar-carrito",
          title: "Comprá con tu cuenta",
          text: "Ingresá o creá tu cuenta y este producto te espera en el carrito. Además, vas a poder seguir tus pedidos.",
        },
    {
      element: "comprar-whatsapp",
      title: "¿Preferís escribirnos?",
      text: "Comprá directo por WhatsApp, sin cuenta. El mensaje sale armado con el producto, el color y la cantidad.",
      optional: true,
    },
    {
      element: "como-sigue",
      title: "Acá no se paga nada",
      text: "Pagás recién cuando hablemos por WhatsApp. En este recuadro te contamos cómo sigue todo.",
    },
  ];
}

function WhatHappensNext() {
  return (
    <section
      aria-labelledby="como-sigue"
      className="rounded-card bg-surface p-5 shadow-md"
      data-ayuda="como-sigue"
    >
      <h2 id="como-sigue" className="text-body-lg font-medium text-ink">
        ¿Cómo sigue después de comprar?
      </h2>

      <ol className="mt-4 flex flex-col gap-3 text-body-sm text-ink-secondary">
        {NEXT_STEPS.map((step, i) => (
          <li key={step} className="flex items-start gap-3">
            {/* El `<ol>` ya numera para el lector de pantalla: si no, diría «uno, uno». */}
            <span
              aria-hidden
              className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-tint text-caption font-medium text-brand"
            >
              {i + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>

      <Button asChild variant="secondary" size="md" className="mt-5 w-full">
        <Link href="/legales/garantias">
          <RotateCcw aria-hidden />
          Garantías y devoluciones
        </Link>
      </Button>
    </section>
  );
}
