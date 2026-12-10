"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { unstable_isUnrecognizedActionError, useRouter } from "next/navigation";
import Link from "next/link";
import { useId, useMemo, useRef, useState, useTransition } from "react";
import {
  Controller,
  useForm,
  useWatch,
  type Control,
  type FieldPath,
} from "react-hook-form";
import type { LexicalEditor } from "lexical";
import type { z } from "zod";

import {
  DescriptionEditor,
  writeMarkdown,
  readMarkdown,
} from "@/components/admin/products/editor";
import { useLeaveWarning } from "@/components/admin/leave-warning";
import { useDraft } from "@/components/admin/draft";
import { ItemEdit } from "@/components/admin/catalog/edit";
import { SaveStatus } from "@/components/admin/save-status";
import { TextField } from "@/components/admin/form";
import {
  ServerError,
  useClearServerError,
} from "@/components/admin/server-error";
import { CardSection, SaveFooter, SectionCard } from "@/components/admin/card";
import { notify, notifyNewVersion } from "@/components/ui/notice";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  controlProps,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  SearchableSelect,
  type SelectOption,
} from "@/components/ui/searchable-select";
import {
  normalizeAmount,
  compare,
  formatMoney,
  isMoney,
  toEditable,
  subtract,
} from "@/lib/money";
import { applyServerErrors } from "@/lib/form";
import { slugify } from "@/lib/slug";
import { createProduct, editProduct } from "@/modules/catalog/products/actions";
import type {
  CatalogOption,
  EditableProduct,
} from "@/modules/catalog/products/queries";
import { productFormInput } from "@/modules/catalog/products/schemas";

type Values = z.input<typeof productFormInput>;

type Draft = {
  name: string;
  sku: string;
  brandId: string;
  categoryId: string;
  price: string;
  discount: string;
  isFeatured: boolean;
  isActive: boolean;
  /** `null` si no se tocó. */
  description: string | null;
};

/** En la base es la columna generada `final_price`; acá todavía no hay fila. */
type View =
  | { status: "incompleto" }
  | { status: "sin-oferta"; price: string }
  | { status: "oferta"; price: string; finalPrice: string }
  | { status: "descuento-invalido" };

/** Un monto, con el «$» adentro y sin enviarse (DESIGN.md, «Montos»). */
function PesosField({
  control,
  name,
  id,
  label,
  hint,
}: {
  control: Control<Values, unknown, z.output<typeof productFormInput>>;
  name: FieldPath<Values>;
  id: string;
  label: React.ReactNode;
  hint?: string;
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const aria = controlProps(id, fieldState.invalid, Boolean(hint));
        return (
          <Field>
            <FieldLabel htmlFor={id}>{label}</FieldLabel>
            <div className="relative">
              <span
                aria-hidden
                className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-body-sm text-ink-secondary"
              >
                $
              </span>
              <Input
                {...field}
                value={String(field.value ?? "")}
                {...aria}
                // No `type="number"`: la rueda del mouse cambia el valor, y en
                // castellano el punto es separador de miles.
                inputMode="decimal"
                className="pl-7 tabular-nums admin:pl-7"
              />
            </div>
            <FieldError id={`${id}-error`} errors={[fieldState.error]} />
            {hint && !fieldState.invalid ? (
              <FieldDescription id={`${id}-ayuda`}>{hint}</FieldDescription>
            ) : null}
          </Field>
        );
      }}
    />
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
): SelectOption[] {
  return all
    .filter((o) => o.isActive || o.id === selected)
    .map((o) => ({
      value: o.id,
      label: o.name,
      note: o.isActive ? undefined : "inactiva",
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
  const form = useForm<Values, unknown, z.output<typeof productFormInput>>({
    resolver: zodResolver(productFormInput),
    defaultValues: {
      name: product?.name ?? "",
      sku: product?.sku ?? "",
      brandId: product?.brandId ?? "",
      categoryId: product?.categoryId ?? "",
      // «89900» y no «89900.00», que en es-AR se lee como error de tipeo.
      price: product ? toEditable(product.price) : "",
      discount:
        product && compare(product.discount, "0.00") > 0
          ? toEditable(product.discount)
          : "",
      isFeatured: product?.isFeatured ?? false,
      isActive: product?.isActive ?? true,
      description: product?.description ?? "",
    },
  });
  useClearServerError(form);
  const { control } = form;
  const { isDirty, dirtyFields } = form.formState;
  // La marca el editor y no `isDirty`: pasar el texto por el editor y volver
  // a Markdown puede no dar lo mismo que vino de la base.
  const [descriptionTouched, setDescriptionTouched] = useState(false);

  const unchanged = product !== null && !descriptionTouched && !isDirty;
  const somethingTyped =
    descriptionTouched ||
    Boolean(
      dirtyFields.name ||
      dirtyFields.sku ||
      dirtyFields.price ||
      dirtyFields.discount,
    );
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

  // El editor lleva su propio estado; el campo `description` recibe su
  // Markdown en cada cambio.
  const editor = useRef<LexicalEditor | null>(null);

  const draft = useDraft<Draft>({
    key: `product:${product?.id ?? "new"}`,
    hasChanges,
    read: () => {
      const v = form.getValues();
      return {
        name: v.name,
        sku: v.sku ?? "",
        brandId: v.brandId,
        categoryId: v.categoryId,
        price: v.price,
        discount: v.discount,
        isFeatured: v.isFeatured ?? false,
        isActive: v.isActive ?? true,
        description: descriptionTouched ? readMarkdown(editor.current) : null,
      };
    },
    restore: (b) => {
      // Contra los valores de antes: lo recuperado queda sin guardar.
      const { description, ...rest } = b;
      for (const [key, value] of Object.entries(rest)) {
        form.setValue(key as keyof typeof rest, value, { shouldDirty: true });
      }
      if (description !== null) writeMarkdown(editor.current, description);
    },
  });

  const [price, discount, name] = useWatch({
    control,
    name: ["price", "discount", "name"],
  });
  const view = useMemo(() => computeView(price, discount), [price, discount]);

  const save = (input: z.output<typeof productFormInput>) => {
    // Lo escrito: el servidor lo vuelve a transformar con su esquema.
    const v = form.getValues();
    const data = {
      name: v.name,
      sku: v.sku ?? "",
      description: v.description ?? "",
      brandId: v.brandId,
      categoryId: v.categoryId,
      price: v.price,
      discount: v.discount.trim() || "0",
      isFeatured: input.isFeatured,
      isActive: input.isActive,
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
          notifyNewVersion();
          return;
        }
        throw error;
      }

      if (!result.ok) {
        applyServerErrors(form.setError, result);
        return;
      }

      draft.discard();

      // Al editar avisa: el listado no distingue lo guardado. Al crear no: lo
      // confirma el drawer del primer color, y el aviso le taparía «Agregar».
      if (product) notify(`Guardaste los cambios de «${input.name}».`);

      router.push(
        product
          ? "/admin/productos"
          : `/admin/productos/${result.data.id}?agregar=color`,
      );
      router.refresh();
    });
  };
  // Armado al enviar y no al pintar: `save` usa el borrador, que guarda refs.
  const submit = (e: React.FormEvent<HTMLFormElement>) =>
    form.handleSubmit(save)(e);

  /** Las recién creadas van arriba. */
  const withCreated = (all: CatalogOption[], kind: "marca" | "categoria") =>
    created[kind].length
      ? [
          ...created[kind].filter((c) => !all.some((o) => o.id === c.id)),
          ...all,
        ]
      : all;

  const offerCreate = (kind: "marca" | "categoria") => ({
    label: kind === "marca" ? "Crear una marca" : "Crear una categoría",
    labelFor: (n: string) =>
      kind === "marca" ? `Crear la marca «${n}»` : `Crear la categoría «${n}»`,
    onCreate: (n: string) => setCreating({ kind, name: n }),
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
          <TextField
            control={control}
            name="name"
            id={`${baseId}-name`}
            label="Nombre"
            maxLength={120}
            autoComplete="off"
            hint={
              // La dirección se lee, no se completa: «slug» es jerga.
              product ? (
                <>
                  Enlace:{" "}
                  <span className="text-ink">/productos/{product.slug}</span>.
                  No cambia al renombrar.
                </>
              ) : name.trim() ? (
                <>
                  Enlace:{" "}
                  <span className="text-ink">/productos/{slugify(name)}</span>
                </>
              ) : (
                // Acá y no como marcador: adentro parecía un nombre ya cargado.
                "Por ejemplo: «Teclado mecánico K120 retroiluminado»."
              )
            }
          />

          <TextField
            control={control}
            name="sku"
            id={`${baseId}-sku`}
            label={
              <>
                SKU{" "}
                <span className="font-normal text-ink-secondary">
                  (opcional)
                </span>
              </>
            }
            maxLength={120}
            autoComplete="off"
          />

          <div className="grid gap-4 sm:grid-cols-2">
            {(
              [
                {
                  key: "brandId",
                  label: "Marca",
                  all: withCreated(brands, "marca"),
                  kind: "marca",
                  placeholder: "Elegí una marca",
                  searchPlaceholder: "Buscar una marca…",
                  noResults: "No hay ninguna marca con ese nombre.",
                },
                {
                  key: "categoryId",
                  label: "Categoría",
                  all: withCreated(categories, "categoria"),
                  kind: "categoria",
                  placeholder: "Elegí una categoría",
                  searchPlaceholder: "Buscar una categoría…",
                  noResults: "No hay ninguna categoría con ese nombre.",
                },
              ] as const
            ).map((select) => (
              <Controller
                key={select.key}
                control={control}
                name={select.key}
                render={({ field, fieldState }) => {
                  const aria = controlProps(
                    `${baseId}-${select.key}`,
                    fieldState.invalid,
                  );
                  return (
                    <Field className="min-w-0">
                      <FieldLabel htmlFor={aria.id}>{select.label}</FieldLabel>
                      <SearchableSelect
                        {...aria}
                        ref={field.ref}
                        value={field.value}
                        onValueChange={field.onChange}
                        options={selectorOptions(select.all, field.value)}
                        placeholder={select.placeholder}
                        searchPlaceholder={select.searchPlaceholder}
                        noResults={select.noResults}
                        create={offerCreate(select.kind)}
                      />
                      <FieldError
                        id={`${aria.id}-error`}
                        errors={[fieldState.error]}
                      />
                    </Field>
                  );
                }}
              />
            ))}
          </div>

          {/* Cuánto sale. */}
          <CardSection id="precio" title="Precio y oferta">
            <div className="grid gap-4 sm:grid-cols-2">
              <PesosField
                control={control}
                name="price"
                id={`${baseId}-price`}
                label="Precio"
              />
              <PesosField
                control={control}
                name="discount"
                id={`${baseId}-discount`}
                label={
                  <>
                    Descuento{" "}
                    <span className="font-normal text-ink-secondary">
                      (opcional)
                    </span>
                  </>
                }
                hint="Dejalo vacío si no hay oferta."
              />
            </div>

            <PriceSummary
              view={view}
              discountFlagged={Boolean(form.formState.errors.discount)}
            />
          </CardSection>

          {/* Cómo se cuenta. */}
          <CardSection
            id="descripcion"
            title="Descripción"
            hint="Podés usar negrita, cursiva, listas y un subtítulo."
          >
            <Controller
              control={control}
              name="description"
              render={({ field, fieldState }) => (
                // El editor no es un `input`: react-hook-form lo enfoca con esto.
                <div
                  className="contents"
                  ref={(el) =>
                    field.ref(
                      el ? { focus: () => editor.current?.focus() } : null,
                    )
                  }
                >
                  <DescriptionEditor
                    id={`${baseId}-description`}
                    initialValue={product?.description ?? ""}
                    editorRef={editor}
                    onChange={() => {
                      setDescriptionTouched(true);
                      field.onChange(readMarkdown(editor.current));
                    }}
                    invalid={fieldState.invalid}
                    describedBy={
                      fieldState.invalid
                        ? `${baseId}-description-error`
                        : undefined
                    }
                  />
                  <FieldError
                    id={`${baseId}-description-error`}
                    errors={[fieldState.error]}
                  />
                </div>
              )}
            />
          </CardSection>

          {/* Dónde se ve. */}
          <CardSection id="publicacion" title="Publicación">
            <label className="flex items-start gap-3">
              <Controller
                control={control}
                name="isActive"
                render={({ field }) => (
                  <Checkbox
                    ref={field.ref}
                    checked={field.value}
                    onCheckedChange={(v) => field.onChange(v === true)}
                    onBlur={field.onBlur}
                    className="mt-0.5"
                  />
                )}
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
              <Controller
                control={control}
                name="isFeatured"
                render={({ field }) => (
                  <Checkbox
                    ref={field.ref}
                    checked={field.value}
                    onCheckedChange={(v) => field.onChange(v === true)}
                    onBlur={field.onBlur}
                    className="mt-0.5"
                  />
                )}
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

          <ServerError form={form} />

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
        <ItemEdit
          kind={creating.kind}
          item={null}
          open
          initialName={creating.name}
          onClose={() => {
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
          onCreate={({ id, name }) => {
            const kind = creating.kind;
            setCreated((before) => ({
              ...before,
              [kind]: [{ id, name, isActive: true }, ...before[kind]],
            }));
            // Después de un intento de guardar, revalida: el aviso se apaga.
            form.setValue(kind === "marca" ? "brandId" : "categoryId", id, {
              shouldDirty: true,
              shouldValidate: form.formState.isSubmitted,
            });
          }}
        />
      ) : null}
    </>
  );
}

/** Siempre del mismo alto, para que los campos de abajo no salten. */
function PriceSummary({
  view,
  discountFlagged,
}: {
  view: View;
  /** El campo ya muestra el aviso: acá no se repite. */
  discountFlagged: boolean;
}) {
  return (
    <div
      aria-live="polite"
      className="flex min-h-14 flex-col justify-center rounded-panel-control bg-surface-sunken px-3 py-2"
    >
      {view.status === "incompleto" ? (
        <p className="text-body-sm text-ink-secondary">
          Poné el precio y acá vas a ver cómo queda.
        </p>
      ) : view.status === "descuento-invalido" && discountFlagged ? (
        <p className="text-body-sm text-ink-secondary">
          Corregí el descuento para ver cómo queda.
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
