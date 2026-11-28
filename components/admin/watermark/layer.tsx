"use client";

import Image from "next/image";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { useId } from "react";

import { Option } from "@/components/admin/form";
import {
  CHECKERBOARD,
  type ScreenLayer,
} from "@/components/admin/watermark/types";
import {
  AccordionContent,
  AccordionHeader,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import type { LibraryImage } from "@/modules/watermark/queries";
import {
  ANCHORS,
  type Anchor,
  type Mode,
} from "@/modules/media/watermark-layers";

/**
 * Los controles que no aplican a la forma elegida no se muestran, en vez de
 * quedar apagados.
 */

const SHAPES: { mode: Mode; title: string; detail: string }[] = [
  {
    mode: "posicion",
    title: "En un lugar",
    detail: "Una esquina, un borde o el centro. Para el logo.",
  },
  {
    mode: "mosaico",
    title: "Repetida",
    detail: "Se repite por toda la foto, como un patrón.",
  },
  {
    mode: "cubrir",
    title: "Cubrir",
    detail: "Tapa toda la foto; si no tiene su forma, se recorta.",
  },
  {
    mode: "estirar",
    title: "Estirar",
    detail: "Tapa toda la foto deformándose hasta entrar justo.",
  },
];

const PLACE_NAME: Record<Anchor, string> = {
  "arriba-izquierda": "Arriba a la izquierda",
  arriba: "Arriba al centro",
  "arriba-derecha": "Arriba a la derecha",
  izquierda: "Al medio a la izquierda",
  centro: "En el centro",
  derecha: "Al medio a la derecha",
  "abajo-izquierda": "Abajo a la izquierda",
  abajo: "Abajo al centro",
  "abajo-derecha": "Abajo a la derecha",
};

/** Dónde va el puntito dentro de cada casilla de la grilla. */
const DOT: Record<Anchor, string> = {
  "arriba-izquierda": "items-start justify-start",
  arriba: "items-start justify-center",
  "arriba-derecha": "items-start justify-end",
  izquierda: "items-center justify-start",
  centro: "items-center justify-center",
  derecha: "items-center justify-end",
  "abajo-izquierda": "items-end justify-start",
  abajo: "items-end justify-center",
  "abajo-derecha": "items-end justify-end",
};

export function LayerEditor({
  layer,
  layerNumber,
  total,
  library,
  collapsible,
  onChange,
  onMove,
  onRemove,
}: {
  layer: ScreenLayer;
  layerNumber: number;
  total: number;
  library: LibraryImage[];
  /** Con dos capas o más, cada una se pliega y se abre de a una. */
  collapsible: boolean;
  onChange: (changes: Partial<ScreenLayer>) => void;
  onMove: (address: -1 | 1) => void;
  onRemove: () => void;
}) {
  const id = useId();
  const image = library.find((i) => i.id === layer.imageId);
  const identity = (
    <Identity
      layer={layer}
      layerNumber={layerNumber}
      total={total}
      image={image}
    />
  );
  const actions = (
    <Actions
      layerNumber={layerNumber}
      total={total}
      onMove={onMove}
      onRemove={onRemove}
    />
  );
  const body = <Body id={id} layer={layer} onChange={onChange} />;

  // Plegada, la cabecera dice lo justo para reconocerla sin abrirla.
  if (collapsible) {
    return (
      <AccordionItem value={layer.key} asChild>
        <li className="flex flex-col py-3 first:pt-0 last:pb-0">
          <AccordionHeader className="items-center gap-2">
            {/* `-m-1.5 p-1.5`: el área que se toca crece sin correr nada. */}
            <AccordionTrigger className="-m-1.5 min-h-11 min-w-0 rounded-panel-control p-1.5 hover:bg-canvas">
              {identity}
            </AccordionTrigger>
            {actions}
          </AccordionHeader>
          <AccordionContent className="pt-5 pb-3">{body}</AccordionContent>
        </li>
      </AccordionItem>
    );
  }

  return (
    <section aria-labelledby={`${id}-titulo`} className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <h3 id={`${id}-titulo`} className="flex min-w-0 flex-1">
          {identity}
        </h3>
        {actions}
      </div>
      {body}
    </section>
  );
}

/** Qué hace la capa, en un renglón: lo que se lee con la capa cerrada. */
function summary(layer: ScreenLayer): string {
  const opacity = `opacidad ${layer.opacityPct}%`;
  switch (layer.mode) {
    case "posicion":
      return `${PLACE_NAME[layer.anchor]} · tamaño ${layer.sizePct}% · ${opacity}`;
    case "mosaico":
      return `Repetida · tamaño ${layer.sizePct}% · ${opacity}`;
    case "cubrir":
      return `Cubre la foto · ${opacity}`;
    case "estirar":
      return `Estirada sobre la foto · ${opacity}`;
  }
}

function Identity({
  layer,
  layerNumber,
  total,
  image,
}: {
  layer: ScreenLayer;
  layerNumber: number;
  total: number;
  image: LibraryImage | undefined;
}) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <span
        aria-hidden
        title={image?.name}
        className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-panel-control border border-border p-0.5"
        style={CHECKERBOARD}
      >
        {image ? (
          <Image
            src={image.url}
            alt=""
            width={image.width}
            height={image.height}
            sizes="40px"
            className="max-h-full w-auto object-contain"
          />
        ) : null}
      </span>
      <span className="flex min-w-0 flex-col">
        {/* Cada pedazo entero: en angosto baja «queda abajo» y no el número. */}
        <span className="flex flex-wrap gap-x-1 text-body-sm font-semibold text-ink">
          <span className="whitespace-nowrap">Capa {layerNumber}</span>
          {total > 1 && (layerNumber === 1 || layerNumber === total) ? (
            <span className="font-normal whitespace-nowrap text-ink-secondary">
              · queda {layerNumber === 1 ? "abajo" : "arriba"}
            </span>
          ) : null}
        </span>
        <span className="text-caption font-normal text-pretty text-ink-secondary">
          {summary(layer)}
        </span>
      </span>
    </span>
  );
}

function Actions({
  layerNumber,
  total,
  onMove,
  onRemove,
}: {
  layerNumber: number;
  total: number;
  onMove: (address: -1 | 1) => void;
  onRemove: () => void;
}) {
  return (
    <div className="flex shrink-0 items-center gap-1">
      {total > 1 ? (
        <>
          <Button
            variant="tertiary"
            size="icon"
            disabled={layerNumber === 1}
            onClick={() => onMove(-1)}
            title="Mover abajo"
          >
            <ArrowDown aria-hidden />
            <span className="sr-only">Mover la capa {layerNumber} abajo</span>
          </Button>
          <Button
            variant="tertiary"
            size="icon"
            disabled={layerNumber === total}
            onClick={() => onMove(1)}
            title="Mover arriba"
          >
            <ArrowUp aria-hidden />
            <span className="sr-only">Mover la capa {layerNumber} arriba</span>
          </Button>
        </>
      ) : null}
      <Button
        variant="destructive-ghost"
        size="icon"
        onClick={onRemove}
        title="Quitar"
      >
        <Trash2 aria-hidden />
        <span className="sr-only">Quitar la capa {layerNumber}</span>
      </Button>
    </div>
  );
}

function Body({
  id,
  layer,
  onChange,
}: {
  id: string;
  layer: ScreenLayer;
  onChange: (changes: Partial<ScreenLayer>) => void;
}) {
  const usesSize = layer.mode === "posicion" || layer.mode === "mosaico";

  return (
    <div className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-body-sm font-medium text-ink">
          Forma
        </legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {SHAPES.map((f) => (
            <Option
              key={f.mode}
              name={`${id}-forma`}
              selected={layer.mode === f.mode}
              onSelect={() => onChange({ mode: f.mode })}
              title={f.title}
              detail={f.detail}
            />
          ))}
        </div>
      </fieldset>

      {layer.mode === "posicion" ? (
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-body-sm font-medium text-ink">
            Lugar{" "}
            <span className="font-normal text-ink-secondary">
              · {PLACE_NAME[layer.anchor].toLowerCase()}
            </span>
          </legend>
          {/* Nueve casillas de 44px, el área táctil de §9; los nombres, para el lector. */}
          <div className="grid w-fit grid-cols-3 gap-1 rounded-panel-control border border-border bg-surface-sunken p-1">
            {ANCHORS.map((anchor) => (
              <label
                key={anchor}
                title={PLACE_NAME[anchor]}
                className={cn(
                  "flex size-11 cursor-pointer rounded-[6px] p-2 transition-colors duration-150",
                  "hover:bg-surface has-checked:bg-accent-tint has-focus-visible:shadow-focus",
                  DOT[anchor],
                )}
              >
                <input
                  type="radio"
                  name={`${id}-lugar`}
                  checked={layer.anchor === anchor}
                  onChange={() => onChange({ anchor })}
                  className="peer sr-only"
                />
                <span
                  aria-hidden
                  className="size-2.5 rounded-[2px] bg-border-strong peer-checked:size-3.5 peer-checked:bg-accent"
                />
                <span className="sr-only">{PLACE_NAME[anchor]}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      {usesSize ? (
        <LabeledSlider
          label={
            layer.mode === "mosaico" ? "Tamaño de cada repetición" : "Tamaño"
          }
          value={layer.sizePct}
          min={5}
          max={100}
          legend={`${layer.sizePct}% del ancho de la foto`}
          onChange={(v) => onChange({ sizePct: v })}
        />
      ) : null}

      {layer.mode === "posicion" ? (
        <LabeledSlider
          label="Separación del borde"
          value={layer.marginPct}
          min={0}
          max={20}
          legend={`${layer.marginPct}% del ancho de la foto`}
          onChange={(v) => onChange({ marginPct: v })}
        />
      ) : null}

      <LabeledSlider
        label="Opacidad"
        value={layer.opacityPct}
        min={5}
        max={100}
        legend={`${layer.opacityPct}%${layer.opacityPct === 100 ? ", como está la imagen" : ""}`}
        onChange={(v) => onChange({ opacityPct: v })}
      />
    </div>
  );
}

function LabeledSlider({
  label,
  value,
  min,
  max,
  legend,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  legend: string;
  onChange: (v: number) => void;
}) {
  return (
    // El tope va en el renglón entero: así el valor termina donde la barra.
    <div className="flex max-w-md flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-body-sm font-medium text-ink">{label}</span>
        <span className="text-caption tabular-nums text-ink-secondary">
          {legend}
        </span>
      </div>
      <Slider
        value={[value]}
        min={min}
        max={max}
        step={1}
        etiquetas={[label]}
        onValueChange={([v]) => onChange(v)}
      />
    </div>
  );
}
