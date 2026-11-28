"use client";

import { Droplets, DropletOff } from "lucide-react";
import { useState, useTransition } from "react";

import { useLeaveWarning } from "@/components/admin/leave-warning";
import { AdminHeader } from "@/components/admin/header";
import { SaveStatus } from "@/components/admin/save-status";
import { WatermarkLibrary } from "@/components/admin/watermark/library";
import { LayerEditor } from "@/components/admin/watermark/layer";
import {
  newLayer,
  withoutKey,
  type ScreenLayer,
} from "@/components/admin/watermark/types";
import { Preview } from "@/components/admin/watermark/preview";
import { Accordion } from "@/components/ui/accordion";
import { notify, notifyWithCaveat } from "@/components/ui/notice";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  setWatermarkEnabled,
  saveWatermarkLayers,
} from "@/modules/watermark/actions";
import type { AdminWatermark } from "@/modules/watermark/queries";
import { MAX_LAYERS } from "@/modules/media/watermark-layers";

/**
 * La pantalla de la marca de agua — RF-39, TS §9.6. Las capas se guardan
 * juntas y la vista previa mira lo que está en pantalla; el interruptor surte
 * efecto en el acto y va aparte.
 */
export function WatermarkEditor({ watermark }: { watermark: AdminWatermark }) {
  const saved = JSON.stringify(watermark.layers);
  const [layers, setLayers] = useState<ScreenLayer[]>(() =>
    withKey(watermark.layers),
  );
  // Con dos capas o más se pliegan y se abre una por vez.
  const [open, setOpen] = useState(() => layers[0]?.key ?? "");
  // Lo del servidor cambió (se guardó, o borrar una imagen se llevó su capa).
  // Durante el render y no en un efecto, para no pintar primero lo viejo.
  const [lastSeen, setLastSeen] = useState(saved);
  if (lastSeen !== saved) {
    setLastSeen(saved);
    const added = withKey(watermark.layers);
    setLayers(added);
    setOpen(added[0]?.key ?? "");
  }

  const onScreen = layers.map(withoutKey);
  const hasChanges = JSON.stringify(onScreen) !== saved;
  const [justSaved, setJustSaved] = useState(false);
  const [saving, startSaving] = useTransition();
  const [error, setError] = useState<string | null>(null);
  useLeaveWarning(hasChanges);

  function change(key: string, changes: Partial<ScreenLayer>) {
    setJustSaved(false);
    setLayers((current) =>
      current.map((c) => (c.key === key ? { ...c, ...changes } : c)),
    );
  }

  function add(imageId: string) {
    if (layers.length >= MAX_LAYERS) return;
    const addedLayer = newLayer(imageId);
    setJustSaved(false);
    setLayers((current) => [...current, addedLayer]);
    setOpen(addedLayer.key);
  }

  function move(index: number, address: -1 | 1) {
    setJustSaved(false);
    setLayers((current) => {
      const other = index + address;
      if (other < 0 || other >= current.length) return current;
      const added = [...current];
      [added[index], added[other]] = [added[other], added[index]];
      return added;
    });
  }

  function remove(key: string) {
    setJustSaved(false);
    setLayers((current) => current.filter((c) => c.key !== key));
  }

  function save() {
    setError(null);
    startSaving(async () => {
      const r = await saveWatermarkLayers({ layers: onScreen });
      if (!r.ok) {
        setError(r.message);
        return;
      }
      setJustSaved(true);
      if (r.data.turnedOff) {
        notifyWithCaveat(
          "Guardamos las capas. Sin ninguna, la marca de agua quedó desactivada.",
        );
      }
    });
  }

  const usedIn = new Map<string, number[]>();
  watermark.layers.forEach((c, i) => {
    usedIn.set(c.imageId, [...(usedIn.get(c.imageId) ?? []), i + 1]);
  });

  const header = {
    title: "Marca de agua",
    back: { href: "/admin/configuracion", label: "Configuración" },
    subtitle:
      "Lo que se pone sobre las fotos de productos que subís mientras está activada, para que no se puedan usar en otro lado.",
  };

  if (watermark.library.length === 0) {
    return (
      <div className="flex w-full max-w-admin-form flex-col gap-4">
        <AdminHeader {...header} />
        <WatermarkLibrary library={watermark.library} usedIn={usedIn} />
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col gap-4">
      {/* El interruptor va en el encabezado: surte efecto solo, sin «Guardar». */}
      <AdminHeader
        {...header}
        badges={
          watermark.enabled ? (
            <Badge tone="success">
              <Droplets aria-hidden />
              Activada
            </Badge>
          ) : (
            <Badge tone="danger">
              <DropletOff aria-hidden />
              Desactivada
            </Badge>
          )
        }
        actions={
          <Switch
            isActive={watermark.enabled}
            hasSavedLayers={watermark.layers.length > 0}
            hasChanges={hasChanges}
          />
        }
      />

      {/* Dos mitades iguales (DESIGN.md, «Guardar»): a la izquierda se arma y
          a la derecha se mira. */}
      <div className="@container">
        <div className="grid max-w-admin-form items-start gap-4 @min-[56rem]:max-w-none @min-[56rem]:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-6 rounded-panel-card border border-border bg-surface p-4">
            <WatermarkLibrary
              library={watermark.library}
              usedIn={usedIn}
              onAddLayer={add}
              moreLayersFit={layers.length < MAX_LAYERS}
            />

            <section
              aria-labelledby="marca-capas"
              className="flex flex-col gap-4 border-t border-border pt-6"
            >
              <div className="flex flex-col gap-1">
                <h2 id="marca-capas" className="text-body font-medium text-ink">
                  Capas
                </h2>
                <p className="text-body-sm text-ink-secondary">
                  Lo que se pega sobre cada foto, en orden: la primera queda
                  abajo. Por ejemplo, el nombre repetido muy suave y el logo en
                  una esquina.
                </p>
              </div>

              {layers.length === 0 ? (
                <div className="flex flex-col items-start gap-3 rounded-panel-image bg-surface-sunken p-4">
                  <p className="text-body-sm text-ink-secondary">
                    Todavía no armaste ninguna. Tocá «Capa» debajo de una de las
                    imágenes de arriba y elegí su lugar, su tamaño y su
                    opacidad.
                  </p>
                </div>
              ) : (
                <>
                  {layers.length === 1 ? (
                    <LayerEditor
                      layer={layers[0]}
                      layerNumber={1}
                      total={1}
                      library={watermark.library}
                      collapsible={false}
                      onChange={(changes) => change(layers[0].key, changes)}
                      onMove={(d) => move(0, d)}
                      onRemove={() => remove(layers[0].key)}
                    />
                  ) : (
                    <Accordion
                      type="single"
                      collapsible
                      value={open}
                      onValueChange={setOpen}
                      asChild
                    >
                      <ul className="flex flex-col divide-y divide-border">
                        {layers.map((layer, i) => (
                          <LayerEditor
                            key={layer.key}
                            layer={layer}
                            layerNumber={i + 1}
                            total={layers.length}
                            library={watermark.library}
                            collapsible
                            onChange={(changes) => change(layer.key, changes)}
                            onMove={(d) => move(i, d)}
                            onRemove={() => remove(layer.key)}
                          />
                        ))}
                      </ul>
                    </Accordion>
                  )}
                  {layers.length < MAX_LAYERS ? null : (
                    <p className="text-caption text-ink-secondary">
                      Entran hasta {MAX_LAYERS} capas.
                    </p>
                  )}
                </>
              )}
            </section>

            {error === null ? null : (
              <p role="alert" className="text-body-sm text-danger">
                {error}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
              <SaveStatus
                status={
                  hasChanges
                    ? "sin-guardar"
                    : justSaved
                      ? "actualizado"
                      : "guardado"
                }
              />
              <Button
                variant="brand"
                loading={saving}
                loadingLabel="Guardando"
                disabled={!hasChanges}
                onClick={save}
              >
                Guardar capas
              </Button>
            </div>
          </div>

          <div className="min-w-0 @min-[56rem]:sticky @min-[56rem]:top-4">
            <Preview layers={onScreen} sample={watermark.sample} />
          </div>
        </div>
      </div>
    </div>
  );
}

function withKey(layers: AdminWatermark["layers"]): ScreenLayer[] {
  return layers.map((c) => ({ ...c, key: crypto.randomUUID() }));
}

/**
 * Activar o desactivar — RF-39. Surte efecto en la próxima subida. No se
 * activa con cambios sin guardar: la primera foto saldría con la marca
 * guardada, no con la que está en pantalla.
 */
function Switch({
  isActive,
  hasSavedLayers,
  hasChanges,
}: {
  isActive: boolean;
  hasSavedLayers: boolean;
  hasChanges: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const reason = isActive
    ? null
    : !hasSavedLayers
      ? "Para activarla, armá al menos una capa y guardala."
      : hasChanges
        ? "Guardá las capas para activarla con lo que ves."
        : null;

  function change(next: boolean) {
    setError(null);
    startTransition(async () => {
      const r = await setWatermarkEnabled({ enabled: next });
      if (!r.ok) {
        setError(r.message);
        return;
      }
      notify(
        next
          ? "Activamos la marca de agua: las próximas fotos que subas la llevan."
          : "Desactivamos la marca de agua: las próximas fotos salen sin ella.",
      );
    });
  }

  return (
    <div className="flex max-w-72 flex-col items-end gap-1.5 text-right">
      {isActive ? (
        <Button
          variant="secondary"
          loading={isPending}
          loadingLabel="Desactivando"
          onClick={() => change(false)}
        >
          <DropletOff aria-hidden />
          Desactivar la marca de agua
        </Button>
      ) : (
        <Button
          variant="secondary"
          loading={isPending}
          loadingLabel="Activando"
          disabled={reason !== null}
          aria-describedby={reason ? "marca-estado-motivo" : undefined}
          onClick={() => change(true)}
        >
          <Droplets aria-hidden />
          Activar la marca de agua
        </Button>
      )}
      {reason ? (
        <p id="marca-estado-motivo" className="text-caption text-ink-secondary">
          {reason}
        </p>
      ) : null}
      {error === null ? null : (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
