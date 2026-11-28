"use client";

import { unstable_isUnrecognizedActionError, useRouter } from "next/navigation";
import Link from "next/link";
import {
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import type { LexicalEditor } from "lexical";

import {
  DescriptionEditor,
  writeMarkdown,
  readMarkdown,
} from "@/components/admin/products/editor";
import { useLeaveWarning } from "@/components/admin/leave-warning";
import { useDraft } from "@/components/admin/draft";
import { EdicionDeItem } from "@/components/admin/catalogo/edicion";
import { SaveStatus } from "@/components/admin/save-status";
import { CardSection, SaveFooter, SectionCard } from "@/components/admin/card";
import { avisar, avisarVersionNueva } from "@/components/ui/aviso";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { FieldHint, Label } from "@/components/ui/label";
import {
  SelectorConBuscador,
  type OpcionDelSelector,
} from "@/components/ui/selector-con-buscador";
import {
  normalizeAmount,
  compare,
  formatMoney,
  isMoney,
  toEditable,
  subtract,
} from "@/lib/money";
import { readErrors, NO_ERRORS, type FormErrors } from "@/lib/form";
import { slugify } from "@/lib/slug";
import { createProduct, editProduct } from "@/modules/catalog/products/actions";
import type {
  CatalogOption,
  EditableProduct,
} from "@/modules/catalog/products/queries";

/** En el orden en que se ven: el foco va al primero con error. */
const FIELDS = [
  "name",
  "sku",
  "brandId",
  "categoryId",
  "price",
  "discount",
  "description",
] as const;

type Field = (typeof FIELDS)[number];

type Draft = {
  nombre: string;
  sku: string;
  marcaId: string;
  categoriaId: string;
  precio: string;
  descuento: string;
  destacado: boolean;
  activo: boolean;
  /** `null` si no se tocó. */
  descripcion: string | null;
};

/** En la base es la columna generada `final_price`; acá todavía no hay fila. */
type View =
  | { status: "incompleto" }
  | { status: "sin-oferta"; price: string }
  | { status: "oferta"; price: string; finalPrice: string }
  | { status: "descuento-invalido" };

function PesosField({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative">
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-body-sm text-ink-secondary"
      >
        $
      </span>
      {children}
    </div>
  );
}

function computeView(price: string, discount: string): View {
  const p = normalizeAmount(price);
  const d = normalizeAmount(discount.trim() || "0");

  if (!isMoney(p) || compare(p, "0.00") <= 0) return { status: "incompleto" };
  if (!isMoney(d)) return { status: "incompleto" };
  if (compare(d, "0.00") === 0) return { status: "sin-oferta", price: p };
  if (compare(d, p) >= 0) return { status: "descuento-invalido" };

  return {
    status: "oferta",
    price: p,
    finalPrice: subtract(p, d),
  };
}

/**
 * Las activas más la elegida aunque esté inactiva: sin ella, guardar le
 * cambiaría la marca a un producto de marca inactiva (RN-11b).
 */
function selectorOptions(
  all: CatalogOption[],
  selected: string,
): OpcionDelSelector[] {
  return all
    .filter((o) => o.isActive || o.id === selected)
    .map((o) => ({
      valor: o.id,
      etiqueta: o.name,
      nota: o.isActive ? undefined : "inactiva",
    }));
}

export function ProductForm({
  product,
  brands,
  categories,
}: {
  /** `null` = alta. */
  product: EditableProduct | null;
  brands: CatalogOption[];
  categories: CatalogOption[];
}) {
  const router = useRouter();
  const baseId = useId();
  const [submitting, startTransition] = useTransition();
  const [errors, setErrors] = useState<FormErrors<Field>>(NO_ERRORS);

  const [name, setName] = useState(product?.name ?? "");
  const [sku, setSku] = useState(product?.sku ?? "");
  const [brandId, setBrandId] = useState(product?.brandId ?? "");
  const [categoryId, setCategoryId] = useState(product?.categoryId ?? "");
  // «89900» y no «89900.00», que en es-AR se lee como error de tipeo.
  const [price, setPrice] = useState(product ? toEditable(product.price) : "");
  const [discount, setDiscount] = useState(
    product && compare(product.discount, "0.00") > 0
      ? toEditable(product.discount)
      : "",
  );
  const [isFeatured, setIsFeatured] = useState(product?.isFeatured ?? false);
  const [isActive, setIsActive] = useState(product?.isActive ?? true);
  const [descriptionTouched, setDescriptionTouched] = useState(false);
  const touchDescription = useCallback(() => setDescriptionTouched(true), []);

  const unchanged =
    product !== null &&
    !descriptionTouched &&
    name === product.name &&
    sku === (product.sku ?? "") &&
    brandId === product.brandId &&
    categoryId === product.categoryId &&
    price === toEditable(product.price) &&
    discount ===
      (compare(product.discount, "0.00") > 0
        ? toEditable(product.discount)
        : "") &&
    isFeatured === product.isFeatured &&
    isActive === product.isActive;
  const somethingTyped =
    name.trim() !== "" ||
    sku.trim() !== "" ||
    price.trim() !== "" ||
    discount.trim() !== "" ||
    descriptionTouched;
  const hasChanges = product ? !unchanged : somethingTyped;
  useLeaveWarning(!submitting && hasChanges);

  // Lo creado acá se suma a las opciones: guardarlo no repinta esta pantalla.
  const [creating, setCreating] = useState<{
    kind: "marca" | "categoria";
    name: string;
  } | null>(null);
  const [created, setCreated] = useState<{
    marca: CatalogOption[];
    categoria: CatalogOption[];
  }>({ marca: [], categoria: [] });

  // La descripción no es estado de React: se lee del editor al enviar.
  const editor = useRef<LexicalEditor | null>(null);

  const draft = useDraft<Draft>({
    key: `producto:${product?.id ?? "nuevo"}`,
    hasChanges,
    read: () => ({
      nombre: name,
      sku,
      marcaId: brandId,
      categoriaId: categoryId,
      precio: price,
      descuento: discount,
      destacado: isFeatured,
      activo: isActive,
      descripcion: descriptionTouched ? readMarkdown(editor.current) : null,
    }),
    restore: (b) => {
      setName(b.nombre);
      setSku(b.sku);
      setBrandId(b.marcaId);
      setCategoryId(b.categoriaId);
      setPrice(b.precio);
      setDiscount(b.descuento);
      setIsFeatured(b.destacado);
      setIsActive(b.activo);
      if (b.descripcion !== null) writeMarkdown(editor.current, b.descripcion);
    },
  });

  const generalError = useRef<HTMLDivElement | null>(null);

  function goToFirstError(nextErrors: FormErrors<Field>) {
    const first = FIELDS.find((c) => nextErrors.fields[c]);

    if (first) {
      document.getElementById(`${baseId}-${first}`)?.focus();
      return;
    }
    // Sin campo señalado, el foco va al mensaje general.
    generalError.current?.focus();
  }

  const view = useMemo(() => computeView(price, discount), [price, discount]);

  const field = (fieldName: Field) => ({
    id: `${baseId}-${fieldName}`,
    "aria-invalid": Boolean(errors.fields[fieldName]) || undefined,
    "aria-describedby": errors.fields[fieldName]
      ? `${baseId}-${fieldName}-error`
      : undefined,
  });

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setErrors(NO_ERRORS);

    const data = {
      name,
      sku,
      description: readMarkdown(editor.current),
      brandId,
      categoryId,
      price,
      discount: discount.trim() || "0",
      isFeatured,
      isActive,
    };

    startTransition(async () => {
      let result;
      try {
        result = product
          ? await editProduct({ id: product.id, ...data })
          : await createProduct(data);
      } catch (error) {
        // Un despliegue con el formulario abierto deja acciones del build
        // anterior. Se ataja acá y no en la pantalla de error, que reemplaza
        // al formulario y se llevaría lo escrito.
        if (unstable_isUnrecognizedActionError(error)) {
          avisarVersionNueva();
          return;
        }
        throw error;
      }

      if (!result.ok) {
        const nextErrors = readErrors<Field>(result);
        setErrors(nextErrors);
        goToFirstError(nextErrors);
        return;
      }

      draft.discard();

      // Al editar avisa: el listado no distingue lo guardado. Al crear no: lo
      // confirma el drawer del primer color, y el aviso le taparía «Agregar».
      if (product) avisar(`Guardaste los cambios de «${name.trim()}».`);

      router.push(
        product
          ? "/admin/productos"
          : `/admin/productos/${result.data.id}?agregar=color`,
      );
      router.refresh();
    });
  }

  /** Las recién creadas van arriba. */
  const withCreated = (all: CatalogOption[], kind: "marca" | "categoria") =>
    created[kind].length
      ? [
          ...created[kind].filter((c) => !all.some((o) => o.id === c.id)),
          ...all,
        ]
      : all;

  const offerCreate = (kind: "marca" | "categoria") => ({
    nueva: kind === "marca" ? "Crear una marca" : "Crear una categoría",
    con: (n: string) =>
      kind === "marca" ? `Crear la marca «${n}»` : `Crear la categoría «${n}»`,
    alCrear: (n: string) => setCreating({ kind, name: n }),
  });

  return (
    <>
      {/* Una sola tarjeta con «Guardar» al pie (DESIGN.md). */}
      <form onSubmit={submit} noValidate className="min-w-0">
        {/* En su lugar y no flotante: sigue a la vista mientras se revisa. */}
        {draft.recovered ? (
          <p
            role="status"
            className="mb-4 rounded-panel-control bg-warning-tint px-3 py-2 text-body-sm text-ink"
          >
            Recuperamos lo que estabas cargando antes de que se recargara la
            página. Todavía no está guardado: revisalo y guardá.
          </p>
        ) : null}

        {/* Qué es. */}
        <SectionCard id="datos" title="Datos del producto">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={field("name").id}>Nombre</Label>
            <Input
              {...field("name")}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={120}
              autoComplete="off"
            />
            <FieldError id={`${baseId}-name-error`}>
              {errors.fields.name}
            </FieldError>

            {/* La dirección se lee, no se completa: «slug» es jerga. */}
            {product ? (
              <FieldHint>
                Enlace:{" "}
                <span className="text-ink">/productos/{product.slug}</span>. No
                cambia al renombrar.
              </FieldHint>
            ) : name.trim() ? (
              <FieldHint>
                Enlace:{" "}
                <span className="text-ink">/productos/{slugify(name)}</span>
              </FieldHint>
            ) : (
              // Acá y no como marcador: adentro parecía un nombre ya cargado.
              <FieldHint>
                Por ejemplo: «Teclado mecánico K120 retroiluminado».
              </FieldHint>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={field("sku").id}>
              SKU{" "}
              <span className="font-normal text-ink-secondary">(opcional)</span>
            </Label>
            <Input
              {...field("sku")}
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              maxLength={120}
              autoComplete="off"
            />
            <FieldError id={`${baseId}-sku-error`}>
              {errors.fields.sku}
            </FieldError>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={field("brandId").id}>Marca</Label>
              <SelectorConBuscador
                {...field("brandId")}
                valor={brandId}
                alCambiar={setBrandId}
                opciones={selectorOptions(
                  withCreated(brands, "marca"),
                  brandId,
                )}
                marcador="Elegí una marca"
                buscar="Buscar una marca…"
                sinResultados="No hay ninguna marca con ese nombre."
                crear={offerCreate("marca")}
              />
              <FieldError id={`${baseId}-brandId-error`}>
                {errors.fields.brandId}
              </FieldError>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={field("categoryId").id}>Categoría</Label>
              <SelectorConBuscador
                {...field("categoryId")}
                valor={categoryId}
                alCambiar={setCategoryId}
                opciones={selectorOptions(
                  withCreated(categories, "categoria"),
                  categoryId,
                )}
                marcador="Elegí una categoría"
                buscar="Buscar una categoría…"
                sinResultados="No hay ninguna categoría con ese nombre."
                crear={offerCreate("categoria")}
              />
              <FieldError id={`${baseId}-categoryId-error`}>
                {errors.fields.categoryId}
              </FieldError>
            </div>
          </div>

          {/* Cuánto sale. */}
          <CardSection id="precio" title="Precio y oferta">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={field("price").id}>Precio</Label>
                <PesosField>
                  <Input
                    {...field("price")}
                    // No `type="number"`: la rueda del mouse cambia el valor,
                    // y en castellano el punto es separador de miles.
                    inputMode="decimal"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="pl-7 tabular-nums admin:pl-7"
                  />
                </PesosField>
                <FieldError id={`${baseId}-price-error`}>
                  {errors.fields.price}
                </FieldError>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor={field("discount").id}>
                  Descuento{" "}
                  <span className="font-normal text-ink-secondary">
                    (opcional)
                  </span>
                </Label>
                <PesosField>
                  <Input
                    {...field("discount")}
                    inputMode="decimal"
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    className="pl-7 tabular-nums admin:pl-7"
                  />
                </PesosField>
                <FieldError id={`${baseId}-discount-error`}>
                  {errors.fields.discount}
                </FieldError>
                <FieldHint>Dejalo vacío si no hay oferta.</FieldHint>
              </div>
            </div>

            <PriceSummary view={view} />
          </CardSection>

          {/* Cómo se cuenta. */}
          <CardSection
            id="descripcion"
            title="Descripción"
            hint="Podés usar negrita, cursiva, listas y un subtítulo."
          >
            <DescriptionEditor
              id={`${baseId}-description`}
              initialValue={product?.description ?? ""}
              editorRef={editor}
              onChange={touchDescription}
              invalid={Boolean(errors.fields.description)}
              describedBy={
                errors.fields.description
                  ? `${baseId}-description-error`
                  : undefined
              }
            />
            <FieldError id={`${baseId}-description-error`}>
              {errors.fields.description}
            </FieldError>
          </CardSection>

          {/* Dónde se ve. */}
          <CardSection id="publicacion" title="Publicación">
            <label className="flex items-start gap-3">
              <Checkbox
                checked={isActive}
                onCheckedChange={(v) => setIsActive(v === true)}
                className="mt-0.5"
              />
              <span className="flex flex-col gap-0.5">
                <span className="text-body-sm font-medium text-ink">
                  Activo en la tienda
                </span>
                <span className="text-caption text-ink-secondary">
                  Si lo desactivás desaparece del sitio al instante, pero sigue
                  acá y en las órdenes que ya lo incluyen.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-3">
              <Checkbox
                checked={isFeatured}
                onCheckedChange={(v) => setIsFeatured(v === true)}
                className="mt-0.5"
              />
              <span className="flex flex-col gap-0.5">
                <span className="text-body-sm font-medium text-ink">
                  Destacado
                </span>
                <span className="text-caption text-ink-secondary">
                  Se adelanta en la portada y en el catálogo. Destacar no
                  publica: si está inactivo, sigue sin aparecer.
                </span>
              </span>
            </label>
          </CardSection>

          <div ref={generalError} tabIndex={-1} className="outline-none">
            <FieldError>{errors.general}</FieldError>
          </div>

          {/* «Cancelar» es un enlace: no hace nada, va a otro lado. */}
          <SaveFooter>
            {/* En el teléfono, en su propio renglón; vacía, en el alta, no
              deja uno en blanco. */}
            <SaveStatus
              status={
                product === null ? null : unchanged ? "guardado" : "sin-guardar"
              }
              className="max-sm:basis-full max-sm:empty:hidden"
            />
            <Button asChild variant="tertiary">
              <Link href="/admin/productos">Cancelar</Link>
            </Button>
            <Button
              type="submit"
              variant="brand"
              loading={submitting}
              loadingLabel="Guardando"
              disabled={unchanged}
            >
              {product ? "Guardar cambios" : "Crear producto"}
            </Button>
          </SaveFooter>
        </SectionCard>
      </form>

      {/* Afuera del `<form>` aunque vaya por portal: en React los eventos
        suben por el árbol de componentes, y «Crear» enviaría el producto. */}
      {creating ? (
        <EdicionDeItem
          tipo={creating.kind}
          item={null}
          abierto
          nombreInicial={creating.name}
          alCerrar={() => {
            const kind = creating.kind;
            setCreating(null);
            // El foco vuelve al selector del que salió.
            requestAnimationFrame(() =>
              document
                .getElementById(
                  `${baseId}-${kind === "marca" ? "brandId" : "categoryId"}`,
                )
                ?.focus(),
            );
          }}
          alCrear={({ id, name }) => {
            const kind = creating.kind;
            setCreated((before) => ({
              ...before,
              [kind]: [{ id, name, isActive: true }, ...before[kind]],
            }));
            if (kind === "marca") setBrandId(id);
            else setCategoryId(id);
          }}
        />
      ) : null}
    </>
  );
}

/** Siempre del mismo alto, para que los campos de abajo no salten. */
function PriceSummary({ view }: { view: View }) {
  return (
    <div
      aria-live="polite"
      className="flex min-h-14 flex-col justify-center rounded-panel-control bg-surface-sunken px-3 py-2"
    >
      {view.status === "incompleto" ? (
        <p className="text-body-sm text-ink-secondary">
          Poné el precio y acá vas a ver cómo queda.
        </p>
      ) : view.status === "descuento-invalido" ? (
        <p className="text-body-sm text-danger">
          El descuento tiene que ser menor que el precio.
        </p>
      ) : view.status === "sin-oferta" ? (
        <p className="text-body-sm text-ink">
          Se muestra{" "}
          <span className="font-semibold tabular-nums">
            {formatMoney(view.price)}
          </span>
          , sin oferta.
        </p>
      ) : (
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="text-body-sm text-ink">Se muestra</span>
          <span className="text-heading font-semibold tabular-nums text-brand">
            {formatMoney(view.finalPrice)}
          </span>
          <span className="text-body-sm tabular-nums text-ink-secondary line-through">
            {formatMoney(view.price)}
          </span>
          {/* Sin «Ahorrás $ X»: la tienda no lo muestra (RN-04c). */}
        </div>
      )}
    </div>
  );
}
