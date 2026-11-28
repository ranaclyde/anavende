"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";

import {
  FEATURED,
  CATEGORY_IMAGE,
  CATEGORY_TEXT,
  LOGO,
  WORDS,
  RELATED,
} from "@/components/admin/catalog/copy";
import {
  RelatedSelection,
  RelatedList,
} from "@/components/admin/catalog/related";
import { FormSection, FormSections } from "@/components/admin/form";
import {
  LOGO_UNTOUCHED,
  LogoSelector,
  type LogoAction,
} from "@/components/admin/logo/selector";
import { avisar } from "@/components/ui/aviso";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { FieldError } from "@/components/ui/field-error";
import { Input, Textarea } from "@/components/ui/input";
import { FieldHint, Label } from "@/components/ui/label";
import { readErrors, NO_ERRORS, type FormErrors } from "@/lib/form";
import { slugify } from "@/lib/slug";
import type {
  RelatableCategory,
  RelatedCategory,
  CatalogItem,
} from "@/modules/catalog/queries";
import {
  createCategory,
  createBrand,
  createColor,
  editCategory,
  editBrand,
  editColor,
} from "@/modules/catalog/actions";
import {
  removeBrandLogo,
  removeCategoryImage,
} from "@/modules/catalog/actions";
import { uploadImage } from "@/modules/media/client";
import { MAX_CATEGORY_TEXT, type ItemType } from "@/modules/catalog/schemas";

type Field = "name" | "hexCode" | "description";

const CREATE = {
  marca: createBrand,
  categoria: createCategory,
  color: createColor,
};

const EDIT = {
  marca: editBrand,
  categoria: editCategory,
  color: editColor,
};

const DEFAULT_HEX = "#8a8a8a";

const NO_RELATED: RelatedCategory[] = [];
const NO_RELATABLE: RelatableCategory[] = [];

/**
 * Sube el logo de la marca, o la imagen de la categoría, por el Route Handler
 * (TS §9.1). Devuelve el motivo del fallo, o `null` si salió bien.
 */
async function uploadLogo(
  kind: "marca" | "categoria",
  id: string,
  file: File,
): Promise<string | null> {
  const r = await uploadImage(
    kind === "marca"
      ? { destino: "marca", brandId: id }
      : { destino: "categoria", categoryId: id },
    file,
  );
  return r.ok ? null : r.message;
}

/** Quitarlo es un booleano y va por una Server Action, no por el Route Handler. */
const REMOVE = {
  marca: removeBrandLogo,
  categoria: removeCategoryImage,
};

/**
 * Alta y edición de un ítem del catálogo, en un drawer — RF-18, DR §6.14.3.
 * La dirección (slug) no es un campo: se deriva del nombre y no cambia al
 * renombrar.
 *
 * Se monta al abrirse y se desmonta al cerrar, y por eso el estado arranca de
 * las props sin efecto que lo reponga. Limpiarlo al abrir no alcanza: el
 * cierre ocurre dentro de una transición que todavía revalida, y reabrir ahí
 * mostraba los valores del ítem anterior.
 *
 * Desde el producto llega con `nombreInicial` y avisa con `alCrear`; ahí no
 * ofrece las relacionadas. Con `incrustado` se pinta adentro del drawer de
 * quien lo usa, como un paso, y el Escape lo maneja el de afuera.
 */
export function ItemEdit({
  kind,
  item,
  open,
  onClose,
  relatable = NO_RELATABLE,
  initialName = "",
  onCreate,
  embedded = false,
}: {
  kind: ItemType;
  /** `null` = alta. */
  item: CatalogItem | null;
  open: boolean;
  onClose: () => void;
  relatable?: RelatableCategory[];
  initialName?: string;
  onCreate?: (created: { id: string; name: string; hexCode: string }) => void;
  embedded?: boolean;
}) {
  const words = WORDS[kind];
  const router = useRouter();
  const baseId = useId();
  const [submitting, startTransition] = useTransition();
  const [errors, setErrors] = useState<FormErrors<Field>>(NO_ERRORS);
  const [name, setName] = useState(item?.name ?? initialName);
  const [hex, setHex] = useState(item?.hexCode ?? DEFAULT_HEX);
  // Una categoría nueva no nace destacada.
  const [featured, setFeatured] = useState(item?.isFeatured ?? false);
  const [text, setText] = useState(item?.description ?? "");
  const original = item?.related ?? NO_RELATED;
  const [related, setRelated] = useState(original);
  // El paso de elegir relacionadas va en el mismo drawer: el formulario se
  // esconde sin desmontarse, así lo escrito sigue al volver.
  const [choosing, setChoosing] = useState(false);
  const chooseButton = useRef<HTMLButtonElement>(null);
  const available = relatable.filter((c) => c.id !== item?.id);
  const [logo, setLogo] = useState<LogoAction>(LOGO_UNTOUCHED);
  const [logoError, setLogoError] = useState<string | null>(null);

  const address = item ? item.slug : slugify(name);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrors(NO_ERRORS);

    const requested = related.map(({ id, reciprocal }) => ({
      id,
      reciprocal,
    }));

    startTransition(async () => {
      const result = item
        ? kind === "color"
          ? await EDIT.color({ id: item.id, name, hexCode: hex })
          : kind === "categoria"
            ? await EDIT.categoria({
                id: item.id,
                name,
                isFeatured: featured,
                description: text,
                related: requested,
              })
            : await EDIT.marca({ id: item.id, name })
        : kind === "color"
          ? await CREATE.color({ name, hexCode: hex })
          : kind === "categoria"
            ? await CREATE.categoria({
                name,
                isFeatured: featured,
                description: text,
                related: requested,
              })
            : await CREATE.marca({ name });

      if (!result.ok) {
        setErrors(readErrors<Field>(result));
        return;
      }

      // Antes del logo: si subirlo falla, la marca ya existe y el producto
      // tiene que poder usarla igual.
      if (!item) {
        onCreate?.({ id: result.data.id, name: name.trim(), hexCode: hex });
      }

      if (kind !== "color" && logo.kind !== "mantener") {
        const id = item?.id ?? result.data.id;

        if (logo.kind === "reemplazar") {
          const failure = await uploadLogo(kind, id, logo.file);
          if (!failure) {
            // Un `fetch`, a diferencia de una Server Action, no trae la vista
            // nueva: sin esto el listado sigue mostrando la fila sin el logo.
            router.refresh();
          }
          if (failure) {
            // La marca ya se guardó: el diálogo queda abierto con el error del logo.
            setLogoError(
              item
                ? failure
                : `${
                    kind === "marca"
                      ? LOGO.failedAfterCreate("La marca", "Editala")
                      : CATEGORY_IMAGE.failedAfterCreate
                  } (${failure})`,
            );
            return;
          }
        } else {
          const r = await REMOVE[kind]({ id });
          if (!r.ok) {
            setLogoError(r.message);
            return;
          }
        }
      }

      // La fila nueva puede ni estar en esta página: sin aviso, guardar no
      // contesta nada (DR §6.15).
      avisar(
        item
          ? `Guardaste ${words.article} ${words.singular} «${name.trim()}».`
          : `Creaste ${words.article} ${words.singular} «${name.trim()}».`,
      );
      onClose();
    });
  };

  const backFromChoose = () => {
    setChoosing(false);
    // El botón vuelve a existir recién en el próximo pintado.
    requestAnimationFrame(() => chooseButton.current?.focus());
  };

  /**
   * Lo que ya estaba conserva su lugar y su «Recíproca»; lo nuevo entra al
   * final. Las inactivas no aparecen para elegir, así que se quedan.
   */
  const applySelection = (checkedIds: string[]) => {
    const checked = new Set(checkedIds);
    const eligible = new Map(available.map((c) => [c.id, c]));
    const remaining = related.filter(
      (r) => checked.has(r.id) || !eligible.has(r.id),
    );
    const existing = new Set(remaining.map((r) => r.id));
    const added = checkedIds
      .filter((m) => !existing.has(m))
      .map((m) => {
        const c = eligible.get(m)!;
        return { ...c, isActive: true, reciprocal: true };
      });
    setRelated([...remaining, ...added]);
    backFromChoose();
  };

  const content = (
    <>
      <SheetHeader>
        <SheetTitle>
          {choosing
            ? RELATED.selectionTitle
            : item
              ? `Editar ${words.singular}`
              : words.newLabel}
        </SheetTitle>
        <SheetDescription>
          {choosing
            ? RELATED.selectionSubtitle(name.trim() || "esta categoría")
            : item
              ? "El nombre cambia en todo el sitio. La dirección se mantiene."
              : onCreate
                ? `Al crear${words.pronoun}, queda ${words.selected}.`
                : "Se va a poder elegir al cargar un producto."}
        </SheetDescription>
      </SheetHeader>

      {choosing ? (
        <RelatedSelection
          id={`${baseId}-eleccion`}
          available={available}
          selected={related.map((r) => r.id)}
          onDone={applySelection}
          onBack={backFromChoose}
        />
      ) : null}

      <SheetForm
        onSubmit={submit}
        noValidate
        className={choosing ? "hidden" : undefined}
      >
        <SheetBody>
          <FormSections>
            <FormSection>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${baseId}-name`}>Nombre</Label>
                <Input
                  id={`${baseId}-name`}
                  name="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoFocus
                  required
                  maxLength={60}
                  aria-invalid={!!errors.fields.name || undefined}
                  aria-describedby={
                    errors.fields.name ? `${baseId}-e-name` : `${baseId}-dir`
                  }
                />
                {errors.fields.name ? (
                  <FieldError id={`${baseId}-e-name`}>
                    {errors.fields.name}
                  </FieldError>
                ) : (
                  <FieldHint id={`${baseId}-dir`}>
                    {address
                      ? `Dirección: /${words.plural}/${address}`
                      : "La dirección se arma con el nombre."}
                    {item && address ? " · No cambia al renombrar." : ""}
                  </FieldHint>
                )}
              </div>

              {kind === "color" ? (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`${baseId}-hex`}>Color</Label>
                  <div className="flex items-center gap-2">
                    {/* El selector nativo y el campo de texto escriben el mismo valor. */}
                    <input
                      type="color"
                      aria-label="Elegir el color a ojo"
                      value={/^#[0-9a-f]{6}$/i.test(hex) ? hex : DEFAULT_HEX}
                      onChange={(e) => setHex(e.target.value)}
                      className="size-10 shrink-0 cursor-pointer rounded-panel-control border border-border bg-surface p-1"
                    />
                    <Input
                      id={`${baseId}-hex`}
                      name="hexCode"
                      value={hex}
                      onChange={(e) => setHex(e.target.value)}
                      spellCheck={false}
                      className="font-mono"
                      aria-invalid={!!errors.fields.hexCode || undefined}
                      aria-describedby={
                        errors.fields.hexCode ? `${baseId}-e-hex` : undefined
                      }
                    />
                  </div>
                  <FieldError id={`${baseId}-e-hex`}>
                    {errors.fields.hexCode}
                  </FieldError>
                </div>
              ) : (
                <LogoSelector
                  id={`${baseId}-logo`}
                  words={kind === "categoria" ? CATEGORY_IMAGE : LOGO}
                  saved={item?.logoUrl ?? null}
                  logo={logo}
                  onChange={setLogo}
                  error={logoError}
                  onError={setLogoError}
                  disabled={submitting}
                />
              )}
            </FormSection>

            {kind === "categoria" ? (
              <FormSection>
                {/* El texto va antes de «Destacada»: es contenido, no orden. */}
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`${baseId}-texto`}>
                    {CATEGORY_TEXT.label}
                  </Label>
                  <Textarea
                    id={`${baseId}-texto`}
                    name="description"
                    rows={3}
                    maxLength={MAX_CATEGORY_TEXT}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    aria-invalid={!!errors.fields.description || undefined}
                    aria-describedby={`${baseId}-texto-ayuda`}
                  />
                  {errors.fields.description ? (
                    <FieldError id={`${baseId}-texto-ayuda`}>
                      {errors.fields.description}
                    </FieldError>
                  ) : (
                    <FieldHint id={`${baseId}-texto-ayuda`}>
                      {CATEGORY_TEXT.hint(MAX_CATEGORY_TEXT)}
                    </FieldHint>
                  )}
                </div>
                <div className="flex flex-col gap-1.5">
                  {/* `htmlFor` sobre el Checkbox de Radix: tocar el texto también marca. */}
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id={`${baseId}-destacada`}
                      checked={featured}
                      onCheckedChange={(v) => setFeatured(v === true)}
                      aria-describedby={`${baseId}-destacada-ayuda`}
                    />
                    <Label htmlFor={`${baseId}-destacada`}>
                      {FEATURED.label}
                    </Label>
                  </div>
                  {/* Alineada con el texto de la etiqueta: casilla de 16px más 8. */}
                  <FieldHint id={`${baseId}-destacada-ayuda`} className="pl-6">
                    {FEATURED.hint}
                  </FieldHint>
                </div>
              </FormSection>
            ) : null}

            {kind === "categoria" && !onCreate ? (
              <RelatedList
                id={`${baseId}-relacionadas`}
                name={name}
                list={related}
                original={original}
                hasChoices={available.length > 0}
                onChange={setRelated}
                onSelect={() => setChoosing(true)}
                disabled={submitting}
                buttonRef={chooseButton}
              />
            ) : null}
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
            loadingLabel={
              logo.kind !== "reemplazar"
                ? "Guardando"
                : kind === "categoria"
                  ? CATEGORY_IMAGE.uploading
                  : LOGO.uploading
            }
          >
            {item ? "Guardar" : "Crear"}
          </Button>
        </SheetFooter>
      </SheetForm>
    </>
  );

  if (embedded) return content;

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent
        onEscapeKeyDown={(e) => {
          // Escape en el paso de elegir vuelve al formulario y no cierra todo.
          if (choosing) {
            e.preventDefault();
            backFromChoose();
          }
        }}
      >
        {content}
      </SheetContent>
    </Sheet>
  );
}
