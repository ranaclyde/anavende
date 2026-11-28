"use client";

import { ArrowDown, ArrowUp, Search, X } from "lucide-react";
import { useDeferredValue, useState } from "react";

import { FormSection } from "@/components/admin/form";
import { RELATED } from "@/components/admin/catalog/copy";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SheetBody, SheetFooter } from "@/components/ui/sheet";
import { normalizeText } from "@/lib/text";
import type {
  RelatableCategory,
  RelatedCategory,
} from "@/modules/catalog/queries";

/**
 * Las categorías relacionadas de una categoría — RF-31. Dos piezas del mismo
 * drawer que nunca se ven a la vez (DR §6.14.2): `ListaDeRelacionadas` y
 * `EleccionDeRelacionadas`.
 *
 * Son controladas: nada se escribe hasta guardar el formulario, y por eso lo
 * que le pasa a la otra categoría se avisa al lado de lo que lo provoca.
 */

export function RelatedList({
  id,
  name,
  list,
  original,
  hasChoices,
  onChange,
  onSelect,
  disabled,
  buttonRef,
}: {
  id: string;
  /** El nombre como está escrito ahora, para los avisos. */
  name: string;
  list: RelatedCategory[];
  /** Cómo estaba guardada: de acá salen los avisos sobre el otro lado. */
  original: RelatedCategory[];
  hasChoices: boolean;
  onChange: (list: RelatedCategory[]) => void;
  onSelect: () => void;
  disabled: boolean;
  /** Para devolverle el foco a «Elegir» al volver del paso de elegir. */
  buttonRef: React.Ref<HTMLButtonElement>;
}) {
  const thisOne = name.trim() || "esta categoría";
  const selected = new Set(list.map((r) => r.id));
  const wasReciprocal = new Map(original.map((r) => [r.id, r.reciprocal]));
  // Las recíprocas que se sacaron de la lista: al guardar se van también del
  // otro lado, y ese renglón ya no está para avisarlo.
  const removed = original.filter((r) => r.reciprocal && !selected.has(r.id));

  const move = (from: number, toward: number) => {
    const next = [...list];
    const [r] = next.splice(from, 1);
    next.splice(toward, 0, r);
    onChange(next);
  };

  return (
    <FormSection
      title={RELATED.label}
      description={RELATED.hint}
      action={
        hasChoices ? (
          <Button
            ref={buttonRef}
            type="button"
            variant="secondary"
            size="sm"
            onClick={onSelect}
            disabled={disabled}
          >
            {RELATED.choose}
          </Button>
        ) : null
      }
    >
      {!hasChoices && list.length === 0 ? (
        <p className="text-body-sm text-ink-secondary">{RELATED.noOthers}</p>
      ) : null}

      {list.length > 0 ? (
        <ol className="flex flex-col divide-y divide-border rounded-panel-control border border-border px-3">
          {list.map((r, i) => (
            <li key={r.id} className="flex flex-col gap-1 py-2">
              <div className="flex items-center gap-3">
                {/* En el teléfono «Recíproca» baja debajo del nombre, o el
                    nombre se queda sin lugar. */}
                <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-body-sm font-medium text-ink">
                        {r.name}
                      </span>
                      {!r.isActive ? (
                        <Badge tone="neutral">{RELATED.inactive}</Badge>
                      ) : null}
                    </span>
                    <span
                      className={
                        r.activeCount === 0
                          ? "text-caption text-warning"
                          : "text-caption text-ink-secondary"
                      }
                    >
                      {RELATED.adds(r.activeCount)}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <Checkbox
                      id={`${id}-${r.id}`}
                      checked={r.reciprocal}
                      onCheckedChange={(v) =>
                        onChange(
                          list.map((x) =>
                            x.id === r.id
                              ? { ...x, reciprocal: v === true }
                              : x,
                          ),
                        )
                      }
                      disabled={disabled}
                      // La etiqueta visible es corta; lo que hace, con los
                      // dos nombres, va en el nombre accesible.
                      aria-label={RELATED.reciprocal(r.name, thisOne)}
                    />
                    <Label
                      htmlFor={`${id}-${r.id}`}
                      className="text-body-sm font-normal text-ink-secondary"
                    >
                      {RELATED.reciprocalShort}
                    </Label>
                  </div>
                </div>

                <div className="flex shrink-0 items-center">
                  <Button
                    type="button"
                    variant="tertiary"
                    size="icon"
                    onClick={() => move(i, i - 1)}
                    disabled={disabled || i === 0}
                    title={`Subir ${r.name}`}
                  >
                    <ArrowUp aria-hidden />
                    <span className="sr-only">Subir {r.name}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="tertiary"
                    size="icon"
                    onClick={() => move(i, i + 1)}
                    disabled={disabled || i === list.length - 1}
                    title={`Bajar ${r.name}`}
                  >
                    <ArrowDown aria-hidden />
                    <span className="sr-only">Bajar {r.name}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="destructive-ghost"
                    size="icon"
                    onClick={() => onChange(list.filter((x) => x.id !== r.id))}
                    disabled={disabled}
                    title={`Quitar ${r.name}`}
                  >
                    <X aria-hidden />
                    <span className="sr-only">Quitar {r.name}</span>
                  </Button>
                </div>
              </div>

              {wasReciprocal.get(r.id) === true && !r.reciprocal ? (
                <p className="text-caption text-warning">
                  {RELATED.stopsRecommending(r.name, thisOne)}
                </p>
              ) : null}
            </li>
          ))}
        </ol>
      ) : null}

      {removed.length > 0 ? (
        <p className="text-caption text-warning">
          {RELATED.removedOnOtherSide(
            removed.map((r) => r.name),
            thisOne,
          )}
        </p>
      ) : null}
    </FormSection>
  );
}

export function RelatedSelection({
  id,
  available,
  selected,
  onDone,
  onBack,
}: {
  id: string;
  /** Las activas, sin la propia. */
  available: RelatableCategory[];
  /** Las que ya están en la lista, para arrancar con su casilla marcada. */
  selected: string[];
  /** Los ids marcados, en el orden en que se marcaron. */
  onDone: (checkedIds: string[]) => void;
  onBack: () => void;
}) {
  const [term, setTerm] = useState("");
  const [checkedIds, setCheckedIds] = useState(() => {
    const possible = new Set(available.map((c) => c.id));
    return selected.filter((e) => possible.has(e));
  });
  // El diferido deja que el campo responda primero con muchos renglones.
  const search = normalizeText(useDeferredValue(term));
  const visible = search
    ? available.filter((c) => normalizeText(c.name).includes(search))
    : available;
  const checked = new Set(checkedIds);

  const toggle = (categoryId: string, v: boolean) =>
    setCheckedIds((m) =>
      v ? [...m, categoryId] : m.filter((x) => x !== categoryId),
    );

  return (
    <>
      <div className="flex shrink-0 flex-col gap-1.5 border-b border-border px-6 py-4">
        <Label htmlFor={`${id}-buscar`}>{RELATED.search}</Label>
        <div className="relative">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-secondary"
          />
          <Input
            id={`${id}-buscar`}
            type="search"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            autoFocus
            autoComplete="off"
            // `admin:pl-9` y no `pl-9`: el `admin:px-3` del campo le gana (DR §6.2.1).
            className="admin:pl-9"
          />
        </div>
      </div>

      <SheetBody className="px-3 py-2">
        {visible.length > 0 ? (
          <ul aria-label={RELATED.label} className="flex flex-col">
            {visible.map((c) => (
              <li key={c.id}>
                <label
                  htmlFor={`${id}-${c.id}`}
                  className="flex min-h-11 cursor-pointer items-center gap-3 rounded-panel-control px-3 py-2 transition-colors duration-150 hover:bg-surface-sunken"
                >
                  <Checkbox
                    id={`${id}-${c.id}`}
                    checked={checked.has(c.id)}
                    onCheckedChange={(v) => toggle(c.id, v === true)}
                  />
                  <span className="min-w-0 flex-1 truncate text-body-sm text-ink">
                    {c.name}
                  </span>
                  <span
                    className={
                      c.activeCount === 0
                        ? "shrink-0 text-caption text-warning"
                        : "shrink-0 text-caption text-ink-secondary tabular-nums"
                    }
                  >
                    {RELATED.products(c.activeCount)}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-3 py-4 text-body-sm text-ink-secondary">
            {RELATED.noMatches(term.trim())}
          </p>
        )}
      </SheetBody>

      <SheetFooter>
        <Button type="button" variant="secondary" onClick={onBack}>
          Volver
        </Button>
        <Button
          type="button"
          variant="brand"
          onClick={() => onDone(checkedIds)}
        >
          {RELATED.done(checkedIds.length)}
        </Button>
      </SheetFooter>
    </>
  );
}
