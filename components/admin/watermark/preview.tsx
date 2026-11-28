"use client";

import { ImageUp, LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { SavableLayer } from "@/components/admin/watermark/types";
import type { SamplePhoto } from "@/modules/watermark/queries";
import { SectionCard } from "@/components/admin/card";
import { Button } from "@/components/ui/button";
import { MAX_FILE_SIZE } from "@/modules/media/sizes";

/** Cuánto se espera a que se deje de mover un control antes de pedir. */
const WAIT_MS = 300;
const WIDTH = 1400;

async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, WIDTH / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("toBlob"))),
      "image/jpeg",
      0.92,
    ),
  );
}

/**
 * La vista previa de la marca — RF-39, TS §9.6. La arma el servidor con la
 * misma función que la subida, con las capas en pantalla sin guardar. La foto
 * se achica acá a 1400px antes de mandarla, porque cada movimiento de un
 * control pide una vista nueva.
 */
export function Preview({
  layers,
  sample,
}: {
  layers: SavableLayer[];
  sample: SamplePhoto | null;
}) {
  const field = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Como texto: el efecto no se dispara por un arreglo nuevo con los mismos valores.
  const layersJson = JSON.stringify(layers);

  const sampleId = sample?.id ?? null;
  const hasPhoto = photo !== null || sampleId !== null;

  useEffect(() => {
    if (!photo && !sampleId) return;
    const controller = new AbortController();

    const clock = setTimeout(async () => {
      setLoading(true);
      const body = new FormData();
      if (photo) body.set("foto", photo, "prueba.jpg");
      else if (sampleId) body.set("muestra", sampleId);
      body.set("capas", layersJson);
      try {
        const r = await fetch("/api/admin/marca-de-agua/vista-previa", {
          method: "POST",
          body,
          signal: controller.signal,
        });
        if (!r.ok) {
          const { message } = (await r.json().catch(() => ({}))) as {
            message?: string;
          };
          setError(
            message ?? "No pudimos armar la vista previa. Probá de nuevo.",
          );
        } else {
          const url = URL.createObjectURL(await r.blob());
          setError(null);
          setResult(url);
        }
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
        setError("No pudimos armar la vista previa. Revisá la conexión.");
      }
      setLoading(false);
    }, WAIT_MS);

    return () => {
      clearTimeout(clock);
      controller.abort();
    };
  }, [photo, sampleId, layersJson]);

  useEffect(
    () => () => {
      if (result) URL.revokeObjectURL(result);
    },
    [result],
  );

  async function choose(file: File) {
    if (!file.type.startsWith("image/") || file.size > MAX_FILE_SIZE) {
      setError("Elegí una foto JPG, PNG o WEBP de hasta 10 MB.");
      return;
    }
    try {
      setPhoto(await shrink(file));
    } catch {
      setError("No pudimos abrir esa foto. Probá con otra.");
    }
  }

  return (
    <SectionCard
      id="marca-vista-previa"
      title="Vista previa"
      hint={
        photo
          ? "Así queda en la ficha del producto, con la foto que elegiste. No se guarda."
          : sample
            ? `Así queda en la ficha del producto, con la última foto que subiste: «${sample.product}».`
            : "Así queda en la ficha del producto. Probala con una foto tuya: no se guarda."
      }
      actions={
        hasPhoto ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => field.current?.click()}
          >
            <ImageUp aria-hidden />
            Cambiar foto
          </Button>
        ) : null
      }
    >
      <input
        ref={field}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void choose(file);
        }}
      />

      {!hasPhoto ? (
        <button
          type="button"
          onClick={() => field.current?.click()}
          className="flex flex-col items-center justify-center gap-2 rounded-panel-image border border-dashed border-border-strong bg-surface-sunken px-6 py-8 text-center transition-colors duration-150 hover:border-accent hover:bg-accent-tint focus-visible:shadow-focus focus-visible:outline-none"
        >
          <ImageUp aria-hidden className="size-6 text-ink-secondary" />
          <span className="text-body-sm font-medium text-ink">
            Elegir una foto para probar
          </span>
          <span className="text-caption text-ink-secondary">
            Una de un producto, como las que subís.
          </span>
        </button>
      ) : (
        <div
          className="relative overflow-hidden rounded-panel-image border border-border bg-surface-sunken"
          aria-busy={loading}
        >
          {result ? (
            // `<img>` y no `next/image`: es un `blob:` recién armado.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={result}
              alt="La foto de prueba con la marca de agua puesta"
              // Con tope de alto: una foto vertical cortaría el pie, donde va el logo.
              className="mx-auto block h-auto max-h-[calc(100dvh-12rem)] w-auto max-w-full"
            />
          ) : (
            <div className="aspect-[4/3]" />
          )}
          {loading ? (
            <span
              role="status"
              className="absolute right-2 top-2 flex items-center gap-1.5 rounded-pill bg-surface/90 px-2.5 py-1 text-caption text-ink-secondary shadow-sm"
            >
              <LoaderCircle
                aria-hidden
                className="size-3.5 animate-spin motion-reduce:animate-none"
              />
              Actualizando
            </span>
          ) : null}
        </div>
      )}

      {error === null ? null : (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      )}

      {hasPhoto && layers.length === 0 ? (
        <p className="text-caption text-ink-secondary">
          Sin capas, la foto sale como la subiste.
        </p>
      ) : null}
    </SectionCard>
  );
}
