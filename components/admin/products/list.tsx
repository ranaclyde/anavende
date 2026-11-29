"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronsUpDown,
  Eye,
  EyeOff,
  Package,
  Pencil,
  Plus,
  Star,
  Trash2,
} from "lucide-react";

import { RestockStock } from "@/components/admin/products/restock";
import { AdminEmpty } from "@/components/admin/empty";
import { whereIs } from "@/components/admin/products/where-is";
import { Badge } from "@/components/ui/badge";
import { notify, notifyWithCaveat } from "@/components/ui/notice";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import {
  withoutFilters,
  filtersUrl,
  sortUrl,
  type ProductFilters,
  type ProductSort,
} from "@/modules/catalog/products/filters";
import {
  setProductFeatured,
  setProductActive,
  deleteProduct,
} from "@/modules/catalog/products/actions";
import type { ListedProduct } from "@/modules/catalog/products/queries";

/** Filtros y orden viven en la URL (`BarraDeFiltros`); acá solo se pinta. */
export function ProductList({
  items,
  filters,
  threshold,
}: {
  items: ListedProduct[];
  filters: ProductFilters;
  /** Stock bajo: `disponible <= umbral`. */
  threshold: number;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<ListedProduct | null>(null);

  // Destacar y desactivar no avisan a propósito: el cambio se ve en la fila.
  const run = (fn: () => Promise<{ ok: boolean; message?: string }>) => {
    setError(null);
    startTransition(async () => {
      const r = await fn();
      if (!r.ok) setError(r.message ?? null);
    });
  };

  const toggleStatus = (p: ListedProduct) =>
    run(() => setProductActive({ id: p.id, isActive: !p.isActive }));

  const toggleFeatured = (p: ListedProduct) =>
    run(() => setProductFeatured({ id: p.id, isFeatured: !p.isFeatured }));

  const deleteItem = (p: ListedProduct) => {
    setToDelete(null);
    setError(null);
    startTransition(async () => {
      const r = await deleteProduct({ id: p.id });
      if (!r.ok) {
        setError(r.message);
        return;
      }
      // Borrar sí avisa: la fila ya no está. Desactivar va con `notifyWithCaveat`
      // para que no se lea como «listo, borrado».
      if (r.data.result === "borrado") {
        notify(`Borraste «${p.name}».`);
      } else {
        notifyWithCaveat(
          `«${p.name}» está en ${whereIs(r.data.orders, r.data.carts)}, así que no se puede borrar: lo desactivamos y ya no se ve en la tienda.`,
        );
      }
    });
  };

  return (
    <div className="@container flex flex-col gap-4">
      {error === null ? null : (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      )}
      {items.length === 0 ? (
        <NoResults filters={filters} />
      ) : (
        <>
          {/* 62rem: las columnas fijas suman 784px y dejan ~200 al nombre. */}
          <div className="hidden overflow-hidden rounded-panel-card border border-border bg-surface @min-[62rem]:block">
            <Table className="table-fixed">
              <TableHeader>
                <TableRow className="hover:bg-surface-sunken">
                  <Header filters={filters} order="nombre">
                    Producto
                  </Header>
                  <Header
                    filters={filters}
                    order="precio"
                    align="right"
                    className="w-36"
                  >
                    Precio
                  </Header>
                  {/* Ancha: entra también el botón de reponer. */}
                  <Header
                    filters={filters}
                    order="stock"
                    align="right"
                    className="w-72"
                  >
                    Disponible
                  </Header>
                  {/* Ancha: «Activo» y la etiqueta en una línea. */}
                  <TableHead className="w-48">Estado</TableHead>
                  <TableHead className="w-40 text-right">
                    <span className="sr-only">Acciones</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>
                      <Name product={p} />
                    </TableCell>
                    <TableCell data-align="right">
                      <Price product={p} />
                    </TableCell>
                    <TableCell data-align="right">
                      {/* El botón antes de las cifras, para que caigan bajo
                          «Disponible». */}
                      <div className="flex items-center justify-end gap-3">
                        <RestockStock
                          productId={p.id}
                          name={p.name}
                          variants={p.variants}
                        />
                        {/* Ancho mínimo: «Reponer» en la misma vertical. */}
                        <div className="min-w-32">
                          <Stock product={p} threshold={threshold} />
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Status product={p} threshold={threshold} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Actions
                        product={p}
                        busy={isPending}
                        onFeature={() => toggleFeatured(p)}
                        onToggle={() => toggleStatus(p)}
                        onDelete={() => setToDelete(p)}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* `grid-cols-1` y no la columna automática: esa crece hasta el
              texto más largo y a 320px la tarjeta se sale de la pantalla. */}
          <ul className="grid grid-cols-1 gap-2 @min-[40rem]:grid-cols-2 @min-[62rem]:hidden">
            {items.map((p) => (
              <li
                key={p.id}
                className="flex flex-col gap-3 rounded-panel-card border border-border bg-surface p-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <Name product={p} />
                  <Status product={p} threshold={threshold} />
                </div>
                {/* Precio y disponible alineados arriba. */}
                <div className="flex items-start justify-between gap-3">
                  <Price product={p} />
                  <Stock product={p} threshold={threshold} />
                </div>
                {/* `flex-wrap`: a 320px, «Reponer» y los íconos no entran en
                    un renglón. */}
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                  <RestockStock
                    productId={p.id}
                    name={p.name}
                    variants={p.variants}
                  />
                  <div className="ml-auto">
                    <Actions
                      product={p}
                      busy={isPending}
                      onFeature={() => toggleFeatured(p)}
                      onToggle={() => toggleStatus(p)}
                      onDelete={() => setToDelete(p)}
                    />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <Dialog
        open={toDelete !== null}
        onOpenChange={(open) => (open ? null : setToDelete(null))}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Borrar «{toDelete?.name}»</DialogTitle>
            <DialogDescription>
              Si el producto está en alguna orden no se borra: lo desactivamos,
              para que la orden se siga leyendo entera. Si no está en ninguna,
              se borra y no hay vuelta atrás.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setToDelete(null)}>
              Cancelar
            </Button>
            <Button
              variant="destructive-solid"
              onClick={() => toDelete && deleteItem(toDelete)}
            >
              Borrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** El segundo clic en la columna activa da vuelta la dirección. */
function Header({
  filters,
  order,
  align,
  className,
  children,
}: {
  filters: ProductFilters;
  order: ProductSort;
  align?: "right";
  className?: string;
  children: React.ReactNode;
}) {
  const isActive = filters.sort === order;
  const ascending = filters.dir === "asc";

  return (
    <TableHead
      data-align={align}
      aria-sort={isActive ? (ascending ? "ascending" : "descending") : "none"}
      className={cn("p-0", className)}
    >
      <Link
        href={sortUrl(filters, order)}
        className={cn(
          "group flex h-9 w-full items-center gap-1 px-3",
          "transition-colors duration-150 hover:text-ink",
          // En columnas de números la flecha va adelante: su hueco invisible
          // corría el título respecto de las cifras.
          align === "right" ? "flex-row-reverse justify-start" : "",
          isActive ? "text-ink" : "",
        )}
      >
        {children}
        {isActive ? (
          ascending ? (
            <ArrowUp aria-hidden className="size-3.5" />
          ) : (
            <ArrowDown aria-hidden className="size-3.5" />
          )
        ) : (
          <ChevronsUpDown
            aria-hidden
            className="size-3.5 opacity-0 transition-opacity duration-150 group-hover:opacity-60 group-focus-visible:opacity-60"
          />
        )}
      </Link>
    </TableHead>
  );
}

function Name({ product }: { product: ListedProduct }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      {/* Sin estrella: «destacado» lo dice la de acciones. */}
      <div className="flex min-w-0 items-center gap-1.5">
        <Link
          href={`/admin/productos/${product.id}`}
          className="truncate font-medium text-ink hover:text-brand"
        >
          {product.name}
        </Link>
      </div>
      <span className="truncate text-caption text-ink-secondary">
        {product.brandName} · {product.categoryName}
      </span>
    </div>
  );
}

function Price({ product }: { product: ListedProduct }) {
  const hasOffer = product.finalPrice !== product.price;

  return (
    // Comprimido, parte en dos renglones y despareja la altura de las filas.
    <div className="flex shrink-0 flex-col items-end gap-0.5 whitespace-nowrap tabular-nums">
      <span className="font-medium text-ink">
        {formatMoney(product.finalPrice)}
      </span>
      {hasOffer ? (
        <span className="text-caption text-ink-secondary line-through">
          {formatMoney(product.price)}
        </span>
      ) : null}
    </div>
  );
}

/** El color acompaña: el estado lo dice la etiqueta de al lado. */
function Stock({
  product,
  threshold,
}: {
  product: ListedProduct;
  threshold: number;
}) {
  // «Sin colores» ya lo dice la etiqueta de al lado.
  if (product.variants === 0) {
    return <span className="text-ink-secondary">—</span>;
  }

  const tone =
    product.negativeVariants > 0 || product.available <= 0
      ? "text-danger"
      : product.available <= threshold
        ? "text-warning"
        : "text-ink";

  return (
    <div className="flex flex-col items-end gap-0.5 tabular-nums">
      <span className={cn("font-medium", tone)}>{product.available}</span>
      <span className="text-caption text-ink-secondary">
        de {product.stockTotal} ·{" "}
        {product.reserved === 1
          ? "1 reservada"
          : `${product.reserved} reservadas`}
      </span>
    </div>
  );
}

function Status({
  product,
  threshold,
}: {
  product: ListedProduct;
  threshold: number;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      <Badge tone={product.isActive ? "success" : "neutral"}>
        {product.isActive ? "Activo" : "Inactivo"}
      </Badge>
      <StockLabel product={product} threshold={threshold} />
    </div>
  );
}

/**
 * Una sola etiqueta: los estados son excluyentes. «Stock negativo» es una
 * discrepancia a corregir (RF-24), no falta de stock.
 */
function StockLabel({
  product,
  threshold,
}: {
  product: ListedProduct;
  threshold: number;
}) {
  if (product.variants === 0) {
    return <Badge tone="warning">Sin colores</Badge>;
  }
  if (product.negativeVariants > 0) {
    return <Badge tone="danger">Stock negativo</Badge>;
  }
  if (product.available <= 0) {
    return <Badge tone="danger">Sin stock</Badge>;
  }
  if (product.available <= threshold) {
    return <Badge tone="warning">Quedan {product.available}</Badge>;
  }
  return null;
}

function Actions({
  product,
  busy,
  onFeature,
  onToggle,
  onDelete,
}: {
  product: ListedProduct;
  busy: boolean;
  onFeature: () => void;
  onToggle: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex items-center justify-end gap-0.5">
      <Button asChild variant="tertiary" size="icon" title="Editar">
        <Link href={`/admin/productos/${product.id}`}>
          <Pencil aria-hidden />
          <span className="sr-only">Editar {product.name}</span>
        </Link>
      </Button>
      <Button
        variant="tertiary"
        size="icon"
        disabled={busy}
        onClick={onFeature}
        aria-pressed={product.isFeatured}
        title={product.isFeatured ? "Quitar de destacados" : "Destacar"}
      >
        {/* Relleno y sin color: en burdeos se confundía con el tacho rojo. */}
        <Star
          aria-hidden
          className={product.isFeatured ? "fill-ink text-ink" : ""}
        />
        <span className="sr-only">
          {product.isFeatured ? "Quitar de destacados" : "Destacar"}{" "}
          {product.name}
        </span>
      </Button>
      <Button
        variant="tertiary"
        size="icon"
        disabled={busy}
        onClick={onToggle}
        title={product.isActive ? "Desactivar" : "Activar"}
      >
        {product.isActive ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
        <span className="sr-only">
          {product.isActive ? "Desactivar" : "Activar"} {product.name}
        </span>
      </Button>
      <Button
        variant="destructive-ghost"
        size="icon"
        disabled={busy}
        onClick={onDelete}
        title="Borrar"
      >
        <Trash2 aria-hidden />
        <span className="sr-only">Borrar {product.name}</span>
      </Button>
    </div>
  );
}

function NoResults({ filters }: { filters: ProductFilters }) {
  return (
    <AdminEmpty
      title={
        filters.q
          ? `No encontramos ningún producto para «${filters.q}».`
          : "Ningún producto coincide con los filtros."
      }
      action={
        <Button asChild variant="secondary" size="sm">
          <Link href={filtersUrl(withoutFilters(filters))}>Limpiar todo</Link>
        </Button>
      }
    >
      Probá con menos filtros, o revisá cómo quedó escrito.
    </AdminEmpty>
  );
}

export function NoProducts() {
  return (
    <AdminEmpty
      icon={Package}
      title="Todavía no cargaste ningún producto."
      action={
        <Button asChild variant="brand" size="sm">
          <Link href="/admin/productos/nuevo">
            <Plus aria-hidden />
            Cargar el primero
          </Link>
        </Button>
      }
    >
      Es lo que se ve en la tienda. Cada uno lleva una marca y una categoría,
      que se cargan desde Catálogo, y después los colores y el stock.
    </AdminEmpty>
  );
}
