"use client";

import { Command } from "cmdk";
import { Check, ChevronDown, Plus, Search } from "lucide-react";
import * as React from "react";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { normalizeText } from "@/lib/text";
import { cn } from "@/lib/utils";

export type SelectOption = {
  value: string;
  label: string;
  /** Va al lado, en tinta secundaria: «inactiva», «ya cargado». */
  note?: string;
  disabled?: boolean;
  /** Lo que va a la izquierda del nombre: la esfera de un color. */
  swatch?: React.ReactNode;
};

/**
 * Selector con buscador para listas que crecen con el catálogo (DR §6.6); las
 * cortas van en `Select`. Filtra acá y no en `cmdk` para respetar el orden de
 * las opciones y comparar sin tildes.
 *
 * Con `create`, «Crear…» está siempre al final, no solo sin resultados, y se
 * esconde si lo escrito ya existe tal cual.
 *
 * El popover es modal: dentro de un diálogo, uno que no lo es deja la rueda
 * del mouse sin efecto sobre la lista.
 */
export function SearchableSelect({
  id,
  ref,
  value,
  onValueChange,
  options,
  placeholder,
  searchPlaceholder,
  noResults,
  create,
  disabled,
  className,
  ...aria
}: {
  id?: string;
  /** Al disparador: para que un formulario le lleve el foco cuando falla. */
  ref?: React.Ref<HTMLButtonElement>;
  value: string;
  onValueChange: (value: string) => void;
  options: readonly SelectOption[];
  /** Lo que dice cuando no hay nada elegido: «Elegí una marca». */
  placeholder: string;
  /** El marcador del buscador: «Buscar una marca…». */
  searchPlaceholder: string;
  /** «No hay ninguna marca con ese nombre.» */
  noResults: string;
  create?: {
    /** Sin nada escrito: «Crear una marca». */
    label: string;
    /** Con lo escrito: «Crear la marca «Sony»». */
    labelFor: (name: string) => string;
    onCreate: (name: string) => void;
  };
  disabled?: boolean;
  /** Del envoltorio, como en `Select`: para fijarle el ancho. */
  className?: string;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [term, setTerm] = React.useState("");
  // Al elegir «Crear» el foco no vuelve al selector: se lo lleva el
  // formulario que se abre, y devolverlo acá se lo robaría.
  const creating = React.useRef(false);

  const selectedOption = options.find((o) => o.value === value);
  const searched = normalizeText(term);
  const shownOptions = searched
    ? options.filter((o) => normalizeText(o.label).includes(searched))
    : options;
  const typedName = term.trim();
  const offerCreate =
    !!create && !options.some((o) => normalizeText(o.label) === searched);

  const handleOpenChange = (v: boolean) => {
    setOpen(v);
    // Un filtro que quedó de la vez anterior escondería opciones sin aviso.
    if (v) {
      setTerm("");
      creating.current = false;
    }
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange} modal>
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id}
          ref={ref}
          // `aria-expanded` y `aria-controls` los pone `PopoverTrigger` al
          // pintar; la regla de lint mira el JSX y no los ve.
          // eslint-disable-next-line jsx-a11y/role-has-required-aria-props
          role="combobox"
          disabled={disabled}
          {...aria}
          className={cn(
            "flex h-12 w-full items-center gap-2 rounded-pill border border-border bg-surface pl-4 pr-3 text-left text-body text-ink",
            "transition-colors duration-150",
            "focus:border-border-strong data-[state=open]:border-border-strong",
            "aria-invalid:border-danger",
            "disabled:cursor-not-allowed disabled:opacity-40",
            "admin:h-10 admin:max-md:h-11 admin:rounded-panel-control admin:pl-3 admin:text-body-sm",
            className,
          )}
        >
          {selectedOption ? (
            <>
              {selectedOption.swatch}
              <span className="min-w-0 flex-1 truncate">
                {selectedOption.label}
                {selectedOption.note ? (
                  <span className="text-ink-secondary">
                    {" "}
                    ({selectedOption.note})
                  </span>
                ) : null}
              </span>
            </>
          ) : (
            <span className="min-w-0 flex-1 truncate text-ink-secondary">
              {placeholder}
            </span>
          )}
          <ChevronDown
            aria-hidden
            className="size-4 shrink-0 text-ink-secondary"
          />
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        // El ancho del campo, con un piso para los nombres largos.
        className="w-[max(var(--radix-popover-trigger-width),16rem)] p-0"
        onCloseAutoFocus={(e) => {
          if (creating.current) e.preventDefault();
        }}
      >
        <Command
          shouldFilter={false}
          loop
          // Parado sobre lo elegido: Enter sin moverse no cambia nada.
          defaultValue={
            selectedOption ? itemValue(selectedOption.value) : undefined
          }
        >
          <div className="flex items-center gap-2 border-b border-border px-3">
            <Search
              aria-hidden
              className="size-4 shrink-0 text-ink-secondary"
            />
            {/* Sin anillo de foco propio: el foco llega acá siempre al abrir y
                el globo es el contorno. */}
            <Command.Input
              value={term}
              onValueChange={setTerm}
              placeholder={searchPlaceholder}
              className="h-10 min-w-0 flex-1 bg-transparent text-body-sm text-ink outline-none placeholder:text-ink-secondary focus-visible:shadow-none max-md:h-11"
            />
          </div>
          {/* El scroll va en las opciones para que «Crear» quede siempre a la
              vista; sigue en `Command.List` porque es parte del listbox. */}
          <Command.List className="p-1">
            <div className="max-h-64 overflow-y-auto overscroll-contain">
              <Command.Empty className="px-2 py-6 text-center text-body-sm text-ink-secondary">
                {noResults}
              </Command.Empty>
              {shownOptions.map((o) => (
                <Command.Item
                  key={o.value}
                  value={itemValue(o.value)}
                  disabled={o.disabled}
                  onSelect={() => {
                    onValueChange(o.value);
                    setOpen(false);
                  }}
                  className={ROW_CLASSES}
                >
                  {o.swatch}
                  <span className="min-w-0 flex-1">
                    {o.label}
                    {o.note ? (
                      <span className="text-ink-secondary"> ({o.note})</span>
                    ) : null}
                    {/* `aria-selected` es de `cmdk` y marca el renglón parado,
                      no el elegido: el tilde se dice en texto. */}
                    {o.value === value ? (
                      <span className="sr-only"> (la actual)</span>
                    ) : null}
                  </span>
                  <Check
                    aria-hidden
                    className={cn(
                      "size-4 shrink-0 text-ink",
                      o.value === value ? "opacity-100" : "opacity-0",
                    )}
                  />
                </Command.Item>
              ))}
            </div>
            {create && offerCreate ? (
              <Command.Item
                value={CREATE_ITEM_VALUE}
                onSelect={() => {
                  creating.current = true;
                  setOpen(false);
                  create.onCreate(typedName);
                }}
                className={cn(
                  ROW_CLASSES,
                  // Separado de las opciones: no es una de ellas.
                  shownOptions.length > 0 &&
                    "relative mt-1 before:absolute before:inset-x-0 before:-top-0.5 before:h-px before:bg-border",
                )}
              >
                <Plus aria-hidden className="size-4 shrink-0 text-ink" />
                <span className="min-w-0 flex-1 font-medium">
                  {typedName ? create.labelFor(typedName) : create.label}
                </span>
              </Command.Item>
            ) : null}
          </Command.List>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

const ROW_CLASSES = cn(
  "flex min-h-9 cursor-default select-none items-center gap-2 rounded-[6px] px-2 py-1.5 text-body-sm text-ink outline-none max-md:min-h-11",
  "data-[selected=true]:bg-surface-sunken",
  "data-[disabled=true]:cursor-not-allowed data-[disabled=true]:opacity-50",
);

/** Otro prefijo que el de las opciones: ninguna puede chocar con él. */
const CREATE_ITEM_VALUE = "crear";

/**
 * No puede ser el valor a secas: «Todas las categorías» vale `""`, y `cmdk`
 * toma una clave vacía como «usá el texto del renglón».
 */
function itemValue(value: string): string {
  return `opcion:${value}`;
}
