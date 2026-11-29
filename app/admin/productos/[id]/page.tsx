import { ArrowDown, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AdminHeader } from "@/components/admin/header";
import { CopyLink } from "@/components/admin/products/copy-link";
import { ProductForm } from "@/components/admin/products/form";
import { ProductVariants } from "@/components/admin/products/variants";
import { GuidedHints, type HintStep } from "@/components/ui/guided-hints";
import { Button } from "@/components/ui/button";
import {
  readEditableProduct,
  productOptions,
} from "@/modules/catalog/products/queries";
import {
  colorSoldCategory,
  colorOptions,
  productVariants,
} from "@/modules/catalog/variants/queries";
import { isWatermarkEnabled } from "@/modules/watermark/queries";
import { absoluteUrl } from "@/lib/seo";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Editar producto" };

/**
 * El segundo paso es el que más ahorra: escribir el total sin lo reservado
 * deja el stock por debajo del real.
 */
const PRODUCT_STEPS: HintStep[] = [
  {
    element: "stock-del-color",
    title: "¿Cuánto podés vender?",
    text: "Lo que manda es «disponibles»: el total menos lo guardado para órdenes activas. Las reservadas salen del total cuando finalizás la orden.",
  },
  {
    element: "corregir-stock",
    title: "Acá corregís el stock",
    text: "Cuando entra mercadería o contás de nuevo, poné el total que tenés en la mano, con lo reservado incluido. Las reservas se descuentan solas.",
  },
];

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ agregar?: string }>;
};

/**
 * `?agregar=color` abre el diálogo de «Agregar color»: el alta termina acá.
 * Al cerrarlo el parámetro se saca, o recargar lo volvería a abrir.
 */
const OPEN_COLOR_CREATE = "color";

/** Sin esta guarda, un `id` que no es uuid da un 500 de Postgres y no un 404. */
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditProductPage({ params, searchParams }: Props) {
  await requireAdmin();

  const [{ id }, query] = await Promise.all([params, searchParams]);

  if (!UUID_PATTERN.test(id)) notFound();

  const [
    product,
    options,
    variants,
    colors,
    categoryWithColor,
    watermarkEnabled,
  ] = await Promise.all([
    readEditableProduct(id),
    productOptions(),
    productVariants(id),
    colorOptions(),
    colorSoldCategory(id),
    isWatermarkEnabled(),
  ]);

  if (!product) notFound();

  return (
    <div className="flex w-full flex-col gap-4">
      <AdminHeader
        title={product.name}
        back={{ href: "/admin/productos", label: "Productos" }}
        actions={
          // `flex-wrap`: a 390px los tres botones no entran en un renglón.
          <div className="flex flex-wrap items-center gap-2">
            {/* Sin colores no hay stock que explicar. */}
            {variants.length > 0 ? (
              <GuidedHints
                id="panel-producto"
                hintSteps={PRODUCT_STEPS}
                size="sm"
              />
            ) : null}
            {/* Solo activo: uno inactivo da 404 en la tienda también para
                quien administra (RN-05). */}
            {product.isActive ? (
              <>
                {/* En otra pestaña, para no perder lo que se está editando. */}
                <Button asChild variant="tertiary" size="sm">
                  <a
                    href={`/productos/${product.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Ver en la tienda
                    <ExternalLink aria-hidden />
                  </a>
                </Button>
                <CopyLink url={absoluteUrl(`/productos/${product.slug}`)} />
              </>
            ) : null}
          </div>
        }
      />

      {/* El formulario conserva el ancho del alta (1024px) para que no salte
          al venir de «Nuevo producto» (§4.1). 1400px = 1024 + 16 + 360 del
          stock. Consulta de contenedor para que contraer el menú cuente. */}
      <div className="@container">
        {/* Apiladas, «Colores y stock» queda lejos: el atajo, solo entonces. */}
        <a
          href="#colores-y-stock"
          className="mb-4 inline-flex items-center gap-1.5 rounded-panel-control text-body-sm text-ink-secondary transition-colors duration-150 hover:text-ink @min-[1400px]:hidden"
        >
          <ArrowDown aria-hidden className="size-4" />
          Ir a colores, stock y fotos
          {variants.length > 0 ? (
            <span className="tabular-nums">
              (
              {variants.length === 1 ? "1 color" : `${variants.length} colores`}
              )
            </span>
          ) : null}
        </a>
        <div className="flex max-w-admin-form flex-col gap-4 @min-[1400px]:max-w-none @min-[1400px]:flex-row @min-[1400px]:items-start">
          <div className="min-w-0 @min-[1400px]:w-admin-form @min-[1400px]:shrink-0">
            <ProductForm
              product={product}
              brands={options.brands}
              categories={options.categories}
            />
          </div>

          {/* Fuera del formulario a propósito: cada variante se guarda sola, en
              el momento, y no se puede anidar un `<form>` en otro. */}
          <div className="min-w-0 @min-[1400px]:flex-1">
            <ProductVariants
              productId={product.id}
              productIsActive={product.isActive}
              variants={variants}
              colors={colors}
              categoryWithColor={categoryWithColor}
              watermark={watermarkEnabled}
              openCreate={query.agregar === OPEN_COLOR_CREATE}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
