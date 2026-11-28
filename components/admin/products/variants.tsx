"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import {
  DropletOff,
  Droplets,
  Palette,
  Pencil,
  Plus,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import Link from "next/link";

import { EdicionDeItem } from "@/components/admin/catalogo/edicion";
import { FormSection, FormSections } from "@/components/admin/form";
import { SectionCard } from "@/components/admin/card";
import { AdminEmpty } from "@/components/admin/empty";
import { DownloadPhotos } from "@/components/admin/products/download-photos";
import { whereIs } from "@/components/admin/products/where-is";
import { VariantImages } from "@/components/admin/products/images";
import { avisar, avisarConPero } from "@/components/ui/aviso";
import {
  Accordion,
  AccordionContent,
  AccordionHeader,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EsferaDeColor } from "@/components/ui/esfera-de-color";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { FieldHint, Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  SelectorConBuscador,
  type OpcionDelSelector,
} from "@/components/ui/selector-con-buscador";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetForm,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { readErrors, NO_ERRORS, type FormErrors } from "@/lib/form";
import {
  addVariant,
  editVariant,
  deleteVariant,
  reuseImages,
} from "@/modules/catalog/variants/actions";
import type {
  ColorOption,
  AdminVariant,
} from "@/modules/catalog/variants/queries";

// Solo en la edición: una imagen se guarda en
// `productos/{productId}/{variantId}/…`, y sin producto no hay dónde.

/** Con más colores que estos, se pliegan y se abre uno por vez. */
const UNTIL_COLLAPSE = 3;

const CARD =
  "flex flex-col gap-3 rounded-panel-card border border-border bg-surface-sunken p-3";

/** El valor para la variante sin color. */
const ONLY = "unico";

const NO_SECOND = "";

/** Sin orden: «Negro/Rojo» y «Rojo/Negro» son la misma variante. */
function combination(first: string | null, second: string | null): string {
  if (!first) return ONLY;
  return second ? [first, second].sort().join("+") : first;
}

function units(n: number): string {
  return n === 1 ? "1 unidad" : `${n} unidades`;
}

function nameOf(v: { colorName: string | null }): string {
  return v.colorName ?? "Único";
}

function initialColor(v: AdminVariant | null): string {
  return v ? (v.colorId ?? ONLY) : "";
}

export function ProductVariants({
  productId,
  productIsActive,
  variants,
  colors,
  categoryWithColor = null,
  watermark = false,
  openCreate = false,
}: {
  productId: string;
  productIsActive: boolean;
  variants: AdminVariant[];
  colors: ColorOption[];
  /** La categoría, si en ella se vende por color. */
  categoryWithColor?: string | null;
  /** Si las fotos que se suban ahora salen con marca de agua. */
  watermark?: boolean;
  /** Llegó `?agregar=color`. */
  openCreate?: boolean;
}) {
  const [editingId, setEditingId] = useState<AdminVariant | null>(null);
  const [adding, setAdding] = useState(openCreate);
  const [toDelete, setToDelete] = useState<AdminVariant | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const pathname = usePathname();

  /** El color recién agregado, hasta que su tarjeta aparezca y se la centre. */
  const forPhotos = useRef<string | null>(null);

  /**
   * Arranca abierto el primero: la guía del producto señala su «Editar». Vacío
   * es todos cerrados.
   */
  const [open, setOpen] = useState(variants[0]?.id ?? "");

  // En un efecto y no al cerrar: la tarjeta no existe hasta que llegan los
  // datos nuevos.
  useEffect(() => {
    const id = forPhotos.current;
    if (!id || !variants.some((v) => v.id === id)) return;
    // Plegado llega cerrado: se abre y el efecto vuelve a correr.
    if (variants.length > UNTIL_COLLAPSE && open !== id) {
      setOpen(id);
      return;
    }
    forPhotos.current = null;

    const card = document.getElementById(`color-${id}`);
    if (!card) return;
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    card.scrollIntoView({
      block: "center",
      behavior: reducedMotion ? "auto" : "smooth",
    });
    // `preventScroll`: el foco no pelea con el desplazamiento de arriba.
    card
      .querySelector<HTMLElement>("[data-agregar-fotos]")
      ?.focus({ preventScroll: true });
  }, [variants, open]);

  // Sigue a `abrirAlta` y no solo lo lee al montar: si se navega a
  // `?agregar=color` desde la ficha misma, React reusa esta instancia.
  const [openCreateSeen, setOpenCreateSeen] = useState(openCreate);
  if (openCreateSeen !== openCreate) {
    setOpenCreateSeen(openCreate);
    if (openCreate) setAdding(true);
  }

  const deleteItem = (v: AdminVariant) => {
    setToDelete(null);
    setError(null);

    startTransition(async () => {
      const r = await deleteVariant({ id: v.id });
      if (!r.ok) {
        setError(r.message);
        return;
      }
      // Aviso flotante: la tarjeta del color ya no está.
      if (r.data.result === "borrado") {
        avisar(`Sacaste «${nameOf(v)}».`);
      } else {
        avisarConPero(
          `«${nameOf(v)}» está en ${whereIs(r.data.orders, r.data.carts)}, así que no se puede sacar: la desactivamos y ya no se ofrece en la tienda.`,
        );
      }
      router.refresh();
    });
  };

  const closeEdit = () => {
    setEditingId(null);
    setAdding(false);

    // Se saca `?agregar=color` para que recargar no reabra el alta. La
    // navegación ya trae los datos: sumar `refresh` los pediría dos veces.
    if (openCreate) {
      router.replace(pathname, { scroll: false });
      return;
    }
    router.refresh();
  };

  return (
    <SectionCard
      id="colores-y-stock"
      title="Colores y stock"
      badges={<WatermarkNotice isActive={watermark} />}
      hint="Cada color lleva su stock y sus fotos."
      actions={
        variants.length === 0 ? null : (
          // Solo con alguna foto propia: un zip vacío no sirve.
          <div className="flex flex-wrap items-center gap-2">
            {variants.some((v) => v.ownImages > 0) ? (
              <DownloadPhotos productId={productId} onFail={setError} />
            ) : null}
            {/* En pizarra: sin colores no hay stock ni fotos. */}
            <Button variant="pizarra" size="sm" onClick={() => setAdding(true)}>
              <Plus aria-hidden />
              Agregar color
            </Button>
          </div>
        )
      }
    >
      {/* Las reglas de las fotos, una vez para toda la sección. */}
      {variants.length === 0 ? null : (
        <p className="text-caption text-ink-secondary">
          Hasta 5 fotos por color. Mejor si son de 1400&nbsp;×&nbsp;1400.
        </p>
      )}

      {error === null ? null : (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      )}
      {/* Avisa y no frena: «Único» puede ser a propósito. */}
      {categoryWithColor && variants.some((v) => v.colorId === null) ? (
        <p className="flex items-start gap-2 rounded-panel-control bg-warning-tint px-3 py-2 text-body-sm text-warning">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>
            Casi todo en {categoryWithColor} tiene color. Con «Único», este
            producto no aparece al filtrar por color.
          </span>
        </p>
      ) : null}
      {variants.length === 0 ? (
        <Empty onAdd={() => setAdding(true)} />
      ) : variants.length > UNTIL_COLLAPSE ? (
        <Accordion
          type="single"
          collapsible
          value={open}
          onValueChange={setOpen}
          asChild
        >
          <ul className="flex flex-col gap-3">
            {variants.map((v) => (
              <AccordionItem key={v.id} value={v.id} asChild>
                <li
                  id={`color-${v.id}`}
                  className={CARD}
                  // Arrastrar fotos encima abre el color.
                  onDragEnter={() => {
                    if (open !== v.id) setOpen(v.id);
                  }}
                >
                  <AccordionHeader className="items-center gap-2">
                    {/* `-m-1.5 p-1.5`: más área táctil, sin correr nada. */}
                    <AccordionTrigger className="-m-1.5 min-h-11 min-w-0 rounded-panel-control p-1.5 hover:bg-canvas">
                      <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
                        <Identity variant={v} />
                        <Statuses variant={v} />
                      </span>
                    </AccordionTrigger>
                    {open === v.id ? (
                      <Actions
                        variant={v}
                        isPending={isPending}
                        onEdit={setEditingId}
                        onTakeOut={setToDelete}
                      />
                    ) : null}
                  </AccordionHeader>
                  {/* `forceMount`: desmontar cortaría una subida en curso. */}
                  <AccordionContent
                    forceMount
                    className="flex flex-col gap-3 data-[state=closed]:hidden"
                  >
                    <Body
                      productId={productId}
                      variant={v}
                      variants={variants}
                    />
                  </AccordionContent>
                </li>
              </AccordionItem>
            ))}
          </ul>
        </Accordion>
      ) : (
        <ul className="flex flex-col gap-3">
          {variants.map((v) => (
            <li key={v.id} id={`color-${v.id}`} className={CARD}>
              <div className="flex items-start justify-between gap-2">
                <Identity variant={v} />
                <div className="flex shrink-0 items-center gap-1">
                  <Statuses variant={v} />
                  <Actions
                    variant={v}
                    isPending={isPending}
                    onEdit={setEditingId}
                    onTakeOut={setToDelete}
                  />
                </div>
              </div>
              <Body productId={productId} variant={v} variants={variants} />
            </li>
          ))}
        </ul>
      )}

      <VariantEdit
        open={adding || editingId !== null}
        productId={productId}
        productIsActive={productIsActive}
        variant={editingId}
        variants={variants}
        colors={colors}
        fromCreate={openCreate && variants.length === 0}
        onAdd={(id) => {
          forPhotos.current = id;
        }}
        onClose={closeEdit}
      />

      <Dialog
        open={toDelete !== null}
        onOpenChange={(open) => (open ? null : setToDelete(null))}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Sacar «{toDelete ? nameOf(toDelete) : ""}»
            </DialogTitle>
            <DialogDescription>
              {toDelete?.orders
                ? "Este color está en órdenes ya hechas, así que no se borra: lo desactivamos para que se sigan leyendo enteras."
                : toDelete?.carts
                  ? "Este color está en el carrito de alguien, así que no se borra: lo desactivamos, y quien lo tenía lo ve como «Ya no disponible»."
                  : "Se van sus fotos y su stock, y no hay vuelta atrás."}
              {toDelete?.lentTo
                ? ` Además, ${toDelete.lentTo === 1 ? "otro color reutiliza" : `${toDelete.lentTo} colores reutilizan`} sus fotos y ${toDelete.lentTo === 1 ? "va a quedarse" : "van a quedarse"} sin ninguna.`
                : ""}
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
              Sacar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionCard>
  );
}

/** Lo que se ve con el color cerrado. */
function Identity({ variant: v }: { variant: AdminVariant }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <Sample hex={v.colorHex} hex2={v.colorHex2} />
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-medium text-ink">{nameOf(v)}</span>
        <Stock variant={v} />
      </span>
    </span>
  );
}

function Statuses({ variant: v }: { variant: AdminVariant }) {
  if (v.isActive && v.colorIsActive !== false) return null;
  return (
    <span className="flex shrink-0 flex-wrap items-center justify-end gap-1">
      {v.isActive ? null : <Badge tone="neutral">Inactiva</Badge>}
      {v.colorIsActive === false ? (
        <Badge tone="warning">Color inactivo</Badge>
      ) : null}
    </span>
  );
}

function Actions({
  variant: v,
  isPending,
  onEdit,
  onTakeOut,
}: {
  variant: AdminVariant;
  isPending: boolean;
  onEdit: (v: AdminVariant) => void;
  onTakeOut: (v: AdminVariant) => void;
}) {
  return (
    <span className="flex shrink-0 items-center gap-1">
      <Button
        variant="tertiary"
        size="icon"
        onClick={() => onEdit(v)}
        disabled={isPending}
        title="Editar"
        data-ayuda="corregir-stock"
      >
        <Pencil aria-hidden />
        <span className="sr-only">Editar {nameOf(v)}</span>
      </Button>
      <Button
        variant="destructive-ghost"
        size="icon"
        onClick={() => onTakeOut(v)}
        disabled={isPending}
        title="Sacar"
      >
        <Trash2 aria-hidden />
        <span className="sr-only">Sacar {nameOf(v)}</span>
      </Button>
    </span>
  );
}

function Body({
  productId,
  variant: v,
  variants,
}: {
  productId: string;
  variant: AdminVariant;
  variants: AdminVariant[];
}) {
  return (
    <>
      <VariantImages
        productId={productId}
        variantId={v.id}
        images={v.images}
        readOnly={v.imagesSourceId !== null}
        label={nameOf(v)}
      />
      {variants.length > 1 ? <Reuse variant={v} variants={variants} /> : null}
    </>
  );
}

function Stock({ variant }: { variant: AdminVariant }) {
  const { stockTotal, reservedStock, available } = variant;

  return (
    <span
      data-ayuda="stock-del-color"
      className="flex flex-wrap items-center gap-x-1.5 text-caption tabular-nums text-ink-secondary"
    >
      <span className={stockTotal < 0 ? "font-medium text-danger" : undefined}>
        {stockTotal} en total
      </span>
      <span aria-hidden>·</span>
      <span>{reservedStock} reservadas</span>
      <span aria-hidden>·</span>
      <span
        // Rojo y no ámbar, como «Sin stock» en el listado.
        className={available <= 0 ? "font-medium text-danger" : "text-ink"}
      >
        {available} disponibles
      </span>
    </span>
  );
}

function Sample({ hex, hex2 }: { hex: string | null; hex2: string | null }) {
  if (!hex) {
    return (
      <span className="grid size-8 shrink-0 place-items-center rounded-pill border border-border-strong bg-surface text-ink-secondary">
        <Palette aria-hidden className="size-4" />
      </span>
    );
  }

  return (
    // `border-strong`: un color claro se pierde en el modo claro y uno
    // oscuro en el oscuro.
    <EsferaDeColor
      hex={hex}
      hex2={hex2}
      className="size-8 border-border-strong"
    />
  );
}

function colorOption(c: ColorOption, taken: boolean): OpcionDelSelector {
  const notes = [
    taken ? "ya cargado" : null,
    c.isActive ? null : "color inactivo",
  ].filter(Boolean);
  return {
    valor: c.id,
    etiqueta: c.name,
    nota: notes.length ? notes.join(", ") : undefined,
    deshabilitada: taken,
    muestra: <SmallSample hex={c.hexCode} />,
  };
}

function SmallSample({ hex }: { hex: string | null }) {
  return hex ? (
    <EsferaDeColor hex={hex} className="size-4 border-border-strong" />
  ) : (
    <Palette aria-hidden className="size-4 shrink-0 text-ink-secondary" />
  );
}

/** Solo las variantes con fotos propias: §9.5 permite un solo salto. */
function Reuse({
  variant,
  variants,
}: {
  variant: AdminVariant;
  variants: AdminVariant[];
}) {
  const router = useRouter();
  const baseId = useId();
  const [saving, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const candidates = variants.filter(
    (o) => o.id !== variant.id && o.imagesSourceId === null,
  );

  if (candidates.length === 0) return null;

  // Solo aparece cuando puede hacer algo: sin fotos propias, o reutilizando.
  const reusing = variant.imagesSourceId !== null;
  const canDelete = variant.ownImages === 0 && variant.lentTo === 0;

  if (!reusing && !canDelete) return null;

  const change = (value: string) => {
    setError(null);
    startTransition(async () => {
      const r = await reuseImages({
        id: variant.id,
        sourceId: value === "" ? null : value,
      });
      if (!r.ok) {
        setError(r.message);
        return;
      }
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${baseId}-fuente`}>Fotos</Label>
      {/* El ancho acá y no en el `Select`: el chevron se posiciona contra su
          envoltorio y quedaría lejos del campo. */}
      <div className="max-w-xs">
        <Select
          id={`${baseId}-fuente`}
          value={variant.imagesSourceId ?? ""}
          disabled={saving}
          onChange={(e) => change(e.target.value)}
        >
          <option value="">
            {reusing ? "Volver a las suyas" : "Las suyas"}
          </option>
          {candidates.map((o) => (
            <option key={o.id} value={o.id}>
              Las mismas que {nameOf(o)}
            </option>
          ))}
        </Select>
      </div>
      <FieldError>{error}</FieldError>
    </div>
  );
}

function Empty({ onAdd }: { onAdd: () => void }) {
  return (
    <AdminEmpty
      inside
      icon={Palette}
      title="Todavía no cargaste ningún color."
      action={
        /* Pizarra y no de marca: §6.3 admite una sola, y es «Guardar». */
        <Button variant="pizarra" size="sm" onClick={onAdd}>
          <Plus aria-hidden />
          Cargar el primero
        </Button>
      }
    >
      Sin colores cargados no hay stock ni fotos, así que el producto no se
      puede vender.
    </AdminEmpty>
  );
}

type Field = "colorId" | "secondaryColorId" | "stockTotal";

const INTEGER = /^\d{1,7}$/;

function VariantEdit({
  open,
  productId,
  productIsActive,
  variant,
  variants,
  colors: fromServer,
  fromCreate,
  onAdd,
  onClose,
}: {
  open: boolean;
  productId: string;
  productIsActive: boolean;
  /** `null` = alta. */
  variant: AdminVariant | null;
  variants: AdminVariant[];
  colors: ColorOption[];
  /** Recién creado el producto, todavía sin colores. */
  fromCreate: boolean;
  onAdd: (id: string) => void;
  onClose: () => void;
}) {
  const baseId = useId();
  // Sin esto, al cerrarse el drawer devolvería el foco a «Agregar color» y la
  // página saltaría hasta ahí antes de bajar a la tarjeta nueva.
  const focusPhotos = useRef(false);
  const [submitting, startTransition] = useTransition();
  const [errors, setErrors] = useState<FormErrors<Field>>(NO_ERRORS);
  const [color, setColor] = useState(() => initialColor(variant));
  const [color2, setColor2] = useState(variant?.secondaryColorId ?? NO_SECOND);
  const [stock, setStock] = useState(String(variant?.stockTotal ?? 0));
  const [isActive, setIsActive] = useState(variant?.isActive ?? true);

  /** Un paso adentro del drawer, no otro encima. `para`: qué selector. */
  const [creating, setCreating] = useState<{
    name: string;
    forField: "color" | "color2";
  } | null>(null);
  // Guardar el color no repinta esta pantalla.
  const [created, setCreated] = useState<ColorOption[]>([]);
  const colors = created.length
    ? [
        ...created.filter((c) => !fromServer.some((o) => o.id === c.id)),
        ...fromServer,
      ]
    : fromServer;

  // Al abrir, arranca de nuevo. Durante el render y no en un efecto, que
  // pintaría primero los valores de la vez anterior.
  const [seen, setSeen] = useState({ open, variant });
  if (seen.open !== open || seen.variant !== variant) {
    setSeen({ open, variant });
    if (open) {
      setErrors(NO_ERRORS);
      setColor(initialColor(variant));
      setColor2(variant?.secondaryColorId ?? NO_SECOND);
      setStock(String(variant?.stockTotal ?? 0));
      setIsActive(variant?.isActive ?? true);
      setCreating(null);
    }
  }

  const offerCreate = (forField: "color" | "color2") => ({
    nueva: "Crear un color",
    con: (n: string) => `Crear el color «${n}»`,
    alCrear: (n: string) => setCreating({ name: n, forField }),
  });

  const backFromCreate = () => {
    const forField = creating?.forField ?? "color";
    setCreating(null);
    // El selector vuelve a existir recién en el próximo pintado.
    requestAnimationFrame(() =>
      document.getElementById(`${baseId}-${forField}`)?.focus(),
    );
  };

  // «Negro» y «Negro/Rojo» conviven: son dos variantes distintas.
  const takenIds = new Set(
    variants
      .filter((v) => v.id !== variant?.id)
      .map((v) => combination(v.colorId, v.secondaryColorId)),
  );
  const second = color2 || null;
  const withColor = !!color && color !== ONLY;

  // Los activos, más los que ya tiene: si no, guardar se los cambiaría.
  const offered = colors.filter(
    (c) =>
      c.isActive ||
      c.id === variant?.colorId ||
      c.id === variant?.secondaryColorId,
  );

  const hasColors = colors.some((c) => c.isActive || c.id === variant?.colorId);

  const validStock = INTEGER.test(stock.trim());

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrors(NO_ERRORS);

    if (!color) {
      setErrors({
        ...NO_ERRORS,
        fields: {
          colorId: "Elegí un color, o «Único» si no se vende por color.",
        },
      });
      return;
    }

    if (!validStock) {
      setErrors({
        ...NO_ERRORS,
        fields: {
          stockTotal: "Poné cuántas unidades hay, en números enteros.",
        },
      });
      return;
    }

    const data = {
      colorId: color === ONLY ? null : color,
      // El segundo puede haber quedado elegido de antes de pasar a «Único».
      secondaryColorId: withColor ? second : null,
      // `Number.parseInt`: la regla de lint prohíbe `Number` por los montos.
      stockTotal: Number.parseInt(stock.trim(), 10),
      isActive,
    };

    startTransition(async () => {
      const r = variant
        ? await editVariant({ id: variant.id, ...data })
        : await addVariant({ productId, ...data });

      if (!r.ok) {
        setErrors(readErrors<Field>(r));
        return;
      }

      // Avisa el drawer y no `alCerrar`, que también es «Cancelar».
      const colorName = (id: string | null) =>
        colors.find((c) => c.id === id)?.name ?? "el color";
      const nameLabel =
        color === ONLY
          ? "Único"
          : data.secondaryColorId
            ? `${colorName(color)}/${colorName(data.secondaryColorId)}`
            : colorName(color);
      avisar(
        variant
          ? `«${nameLabel}» quedó con ${units(data.stockTotal)} en total.`
          : `Agregaste «${nameLabel}» con ${units(data.stockTotal)}.`,
      );
      if (!variant && "id" in r.data) {
        focusPhotos.current = true;
        onAdd(r.data.id);
      }
      onClose();
    });
  };

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent
        onCloseAutoFocus={(e) => {
          if (!focusPhotos.current) return;
          focusPhotos.current = false;
          e.preventDefault();
        }}
        onEscapeKeyDown={(e) => {
          // Escape al crear vuelve a la variante, sin perder lo cargado.
          if (creating) {
            e.preventDefault();
            backFromCreate();
          }
        }}
      >
        {creating ? (
          <EdicionDeItem
            tipo="color"
            item={null}
            abierto
            incrustado
            nombreInicial={creating.name}
            alCerrar={backFromCreate}
            alCrear={({ id, name, hexCode }) => {
              setCreated((before) => [
                { id, name, hexCode, isActive: true },
                ...before,
              ]);
              if (creating.forField === "color") {
                setColor(id);
              } else {
                setColor2(id);
              }
            }}
          />
        ) : (
          <>
            <SheetHeader>
              <SheetTitle>
                {variant ? `Editar «${nameOf(variant)}»` : "Agregar un color"}
              </SheetTitle>
              {/* Recién creado el producto, confirma el alta. */}
              <SheetDescription>
                {variant
                  ? "Las fotos se cambian en la tarjeta del color."
                  : fromCreate
                    ? "Creaste el producto. Cargale un color para poder venderlo, y después te llevamos a sus fotos."
                    : "Al agregarlo te llevamos a su tarjeta, para que le sumes las fotos."}
              </SheetDescription>
            </SheetHeader>

            <SheetForm onSubmit={submit} noValidate>
              <SheetBody>
                {/* Dos secciones, por la regla del aire. */}
                <FormSections>
                  <FormSection>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor={`${baseId}-color`}>Color</Label>
                      <SelectorConBuscador
                        id={`${baseId}-color`}
                        valor={color}
                        alCambiar={(v) => {
                          setColor(v);
                          // El segundo no puede repetir al primero.
                          if (v === color2) setColor2(NO_SECOND);
                        }}
                        aria-invalid={!!errors.fields.colorId || undefined}
                        aria-describedby={
                          errors.fields.colorId
                            ? `${baseId}-e-color`
                            : `${baseId}-ayuda-color`
                        }
                        opciones={[
                          {
                            valor: ONLY,
                            etiqueta: "Único — no se vende por color",
                            nota: takenIds.has(ONLY) ? "ya cargado" : undefined,
                            deshabilitada: takenIds.has(ONLY),
                            muestra: <SmallSample hex={null} />,
                          },
                          ...offered.map((c) =>
                            colorOption(
                              c,
                              takenIds.has(combination(c.id, second)),
                            ),
                          ),
                        ]}
                        marcador="Elegí un color"
                        buscar="Buscar un color…"
                        sinResultados="No hay ningún color con ese nombre."
                        crear={offerCreate("color")}
                      />
                      {errors.fields.colorId ? (
                        <FieldError id={`${baseId}-e-color`}>
                          {errors.fields.colorId}
                        </FieldError>
                      ) : (
                        <FieldHint id={`${baseId}-ayuda-color`}>
                          {/* Sin colores, dice que igual se puede seguir. */}
                          {!hasColors
                            ? "Podés venderlo sin colores, o crear uno desde la lista."
                            : color === ONLY
                              ? // Corta a propósito: «Único» saca del filtro.
                                "Solo si el color no importa, como en una memoria RAM."
                              : "Si no está, escribilo y crealo desde la lista."}
                        </FieldHint>
                      )}
                    </div>

                    {withColor && (
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor={`${baseId}-color2`}>
                          Segundo color{" "}
                          <span className="font-normal text-ink-secondary">
                            (opcional)
                          </span>
                        </Label>
                        <SelectorConBuscador
                          id={`${baseId}-color2`}
                          valor={color2}
                          alCambiar={setColor2}
                          aria-invalid={
                            !!errors.fields.secondaryColorId || undefined
                          }
                          aria-describedby={
                            errors.fields.secondaryColorId
                              ? `${baseId}-e-color2`
                              : `${baseId}-ayuda-color2`
                          }
                          opciones={[
                            {
                              valor: NO_SECOND,
                              etiqueta: "Ninguno — es de un solo color",
                              nota: takenIds.has(combination(color, null))
                                ? "ya cargado"
                                : undefined,
                              deshabilitada: takenIds.has(
                                combination(color, null),
                              ),
                            },
                            ...offered
                              .filter((c) => c.id !== color)
                              .map((c) =>
                                colorOption(
                                  c,
                                  takenIds.has(combination(color, c.id)),
                                ),
                              ),
                          ]}
                          marcador="Ninguno — es de un solo color"
                          buscar="Buscar un color…"
                          sinResultados="No hay ningún color con ese nombre."
                          crear={offerCreate("color2")}
                        />
                        {errors.fields.secondaryColorId ? (
                          <FieldError id={`${baseId}-e-color2`}>
                            {errors.fields.secondaryColorId}
                          </FieldError>
                        ) : (
                          <FieldHint id={`${baseId}-ayuda-color2`}>
                            Para productos de dos colores, como negro con rojo.
                          </FieldHint>
                        )}
                      </div>
                    )}
                  </FormSection>

                  <FormSection>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor={`${baseId}-stock`}>Stock</Label>
                      <Input
                        id={`${baseId}-stock`}
                        // No `type="number"`: la rueda cambiaría el stock.
                        inputMode="numeric"
                        value={stock}
                        onChange={(e) => setStock(e.target.value)}
                        className="tabular-nums"
                        aria-invalid={!!errors.fields.stockTotal || undefined}
                        aria-describedby={
                          errors.fields.stockTotal
                            ? `${baseId}-e-stock`
                            : `${baseId}-ayuda-stock`
                        }
                      />
                      {errors.fields.stockTotal ? (
                        <FieldError id={`${baseId}-e-stock`}>
                          {errors.fields.stockTotal}
                        </FieldError>
                      ) : (
                        <FieldHint id={`${baseId}-ayuda-stock`}>
                          Las unidades que hay. Cada cambio queda registrado
                          como un ajuste.
                          {variant && variant.reservedStock > 0
                            ? variant.reservedStock === 1
                              ? " Hay 1 reservada, así que no puede bajar de ese número."
                              : ` Hay ${variant.reservedStock} reservadas, así que no puede bajar de ese número.`
                            : ""}
                        </FieldHint>
                      )}
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center gap-2">
                        <Checkbox
                          id={`${baseId}-activa`}
                          checked={isActive}
                          onCheckedChange={(v) => setIsActive(v === true)}
                          aria-describedby={`${baseId}-ayuda-activa`}
                        />
                        <Label htmlFor={`${baseId}-activa`}>
                          Se ofrece en la tienda
                        </Label>
                      </div>
                      <FieldHint id={`${baseId}-ayuda-activa`}>
                        {productIsActive
                          ? "Si la desactivás, el color deja de aparecer en la ficha y el resto sigue igual."
                          : "El producto está inactivo, así que por ahora no se ve ningún color."}
                      </FieldHint>
                    </div>
                  </FormSection>
                </FormSections>

                <FieldError className="mt-5">{errors.general}</FieldError>
              </SheetBody>

              <SheetFooter>
                <Button type="button" variant="secondary" onClick={onClose}>
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  variant="brand"
                  loading={submitting}
                  loadingLabel="Guardando"
                >
                  {variant ? "Guardar" : "Agregar"}
                </Button>
              </SheetFooter>
            </SheetForm>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

/** Avisa y no bloquea; enlaza a su pantalla, que es donde se cambia. */
function WatermarkNotice({ isActive }: { isActive: boolean }) {
  return (
    <Link
      href="/admin/configuracion/marca-de-agua"
      className="rounded-pill outline-none focus-visible:shadow-focus"
    >
      <Badge
        tone={isActive ? "success" : "danger"}
        className="underline-offset-2 hover:underline"
      >
        {isActive ? <Droplets aria-hidden /> : <DropletOff aria-hidden />}
        {isActive ? "Marca de agua activada" : "Marca de agua desactivada"}
      </Badge>
    </Link>
  );
}
