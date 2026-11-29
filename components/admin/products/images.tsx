"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  ImagePlus,
  Maximize2,
  MoreVertical,
  Star,
  Trash2,
  MoveLeft,
  MoveRight,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FieldError } from "@/components/ui/field-error";
import { PhotoViewer } from "@/components/ui/photo-viewer";
import { cn } from "@/lib/utils";
import { deleteImage, reorderImages } from "@/modules/catalog/variants/actions";
import type { VariantImage } from "@/modules/catalog/variants/queries";
import {
  rejectionReason,
  uploadImage,
  type UploadProgress,
} from "@/modules/media/client";
import { MAX_PER_VARIANT, ACCEPTED_TYPES } from "@/modules/media/sizes";

/**
 * La principal es la de la posición 0 (TECHNICAL-SPEC «La imagen principal»).
 * El menú de cada imagen reemplaza al arrastre en el teléfono y el teclado.
 */

type Upload = {
  key: string;
  name: string;
  file: File;
  preview: string;
  phase: UploadProgress["phase"];
  percent: number;
};

export function VariantImages({
  productId,
  variantId,
  images,
  /** Reutiliza las de otra variante: se ven pero no se tocan. */
  readOnly,
  label,
}: {
  productId: string;
  variantId: string;
  images: VariantImage[];
  readOnly: boolean;
  label: string;
}) {
  const router = useRouter();
  const [saving, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState<Upload[]>([]);
  const [overZone, setOverZone] = useState(false);
  const fileField = useRef<HTMLInputElement>(null);
  /** Posición de la foto abierta en el visor; `null` = cerrado. */
  const [enlarged, setEnlarged] = useState<number | null>(null);

  // El orden en pantalla, que se adelanta al del servidor. Se resincroniza
  // durante el render y no en un efecto, que pintaría primero el viejo.
  const serverIds = images.map((i) => i.id).join("|");
  const [order, setOrder] = useState<string[]>(() => images.map((i) => i.id));
  const [lastSeen, setLastSeen] = useState(serverIds);

  if (lastSeen !== serverIds) {
    setLastSeen(serverIds);
    setOrder(images.map((i) => i.id));
  }

  const dragged = useRef<string | null>(null);

  // También en un ref y no solo en el estado: `dragover` y `drop` pueden
  // llegar en la misma tanda, React agrupa los `setState` y `drop` leería el
  // `order` anterior, sin guardar nada.
  const pendingOrder = useRef<string[] | null>(null);
  const previews = useRef(new Set<string>());

  useEffect(() => {
    const open = previews.current;
    return () => {
      for (const url of open) URL.revokeObjectURL(url);
      open.clear();
    };
  }, []);

  const byId = new Map(images.map((i) => [i.id, i]));
  const visible = order.flatMap((id) => {
    const image = byId.get(id);
    return image ? [image] : [];
  });

  const space = MAX_PER_VARIANT - visible.length - uploading.length;

  const add = (selected: File[]) => {
    setError(null);
    if (!selected.length) return;

    if (space <= 0) {
      setError(
        `Ya hay ${MAX_PER_VARIANT} imágenes, que son las que entran. Borrá una para subir otra.`,
      );
      return;
    }

    const accepted: File[] = [];
    let firstReason: string | null = null;
    let rejected = 0;

    for (const file of selected) {
      const reason = rejectionReason(file);
      if (reason) {
        firstReason ??= `«${file.name}»: ${reason}`;
        rejected++;
        continue;
      }
      accepted.push(file);
    }

    const fit = accepted.slice(0, space);
    const extra = accepted.length - fit.length;

    if (firstReason) {
      setError(
        rejected === 1
          ? firstReason
          : `${firstReason} (y ${rejected - 1} ${rejected - 1 === 1 ? "archivo más" : "archivos más"} rechazados)`,
      );
    } else if (extra > 0) {
      setError(
        `Entran ${MAX_PER_VARIANT} imágenes por color, así que subimos ${fit.length} y dejamos ${extra} afuera.`,
      );
    }

    if (!fit.length) return;

    const queue: Upload[] = fit.map((file) => {
      const preview = URL.createObjectURL(file);
      previews.current.add(preview);
      return {
        key: crypto.randomUUID(),
        name: file.name,
        file,
        preview,
        phase: "subiendo",
        percent: 0,
      };
    });

    setUploading((previous) => [...previous, ...queue]);
    void run(queue);
  };

  // De a una: cada subida son tres conversiones de sharp, en 4 GB.
  const run = async (queue: Upload[]) => {
    let any = false;
    let failure: string | null = null;

    for (const item of queue) {
      const result = await uploadImage(
        { destino: "variante", productId, variantId },
        item.file,
        (progress) =>
          setUploading((previous) =>
            previous.map((s) =>
              s.key === item.key ? { ...s, ...progress } : s,
            ),
          ),
      );

      URL.revokeObjectURL(item.preview);
      previews.current.delete(item.preview);
      setUploading((previous) => previous.filter((s) => s.key !== item.key));

      if (result.ok) any = true;
      else failure ??= `«${item.name}»: ${result.message}`;
    }

    if (failure) setError(failure);

    // El Route Handler invalida la caché, pero un envío por XHR no trae la
    // vista nueva: sin esto la galería sigue vacía.
    if (any) router.refresh();
  };

  const apply = (next: string[]) => {
    setOrder(next);
    setError(null);

    startTransition(async () => {
      const r = await reorderImages({ variantId, ids: next });
      if (!r.ok) {
        setError(r.message);
        // Al del servidor, no al que había en pantalla.
        setOrder(images.map((i) => i.id));
        return;
      }
      router.refresh();
    });
  };

  const move = (id: string, step: number) => {
    const from = order.indexOf(id);
    const to = from + step;
    if (from < 0 || to < 0 || to >= order.length) return;
    const next = [...order];
    next.splice(to, 0, ...next.splice(from, 1));
    apply(next);
  };

  const makePrimary = (id: string) => {
    if (order[0] === id) return;
    apply([id, ...order.filter((x) => x !== id)]);
  };

  const deleteItem = (id: string) => {
    setError(null);
    startTransition(async () => {
      const r = await deleteImage({ id });
      if (!r.ok) {
        setError(r.message);
        return;
      }
      router.refresh();
    });
  };

  const onHover = (overId: string) => {
    const id = dragged.current;
    if (!id || id === overId) return;

    // Del ref si hay un arrastre en curso, del estado si recién empieza.
    const current = pendingOrder.current ?? order;
    const from = current.indexOf(id);
    const to = current.indexOf(overId);
    if (from < 0 || to < 0) return;

    const next = [...current];
    next.splice(to, 0, ...next.splice(from, 1));
    pendingOrder.current = next;
    setOrder(next);
  };

  const onDrop = () => {
    const wasDragging = dragged.current !== null;
    const next = pendingOrder.current;
    dragged.current = null;
    pendingOrder.current = null;

    if (wasDragging && next && next.join("|") !== serverIds) apply(next);
  };

  // La guarda del ref no sobra: Chrome adjunta el archivo al arrastrar un
  // `<img>`: una miniatura reordenada llega con `Files` y se subiría.
  const hasFiles = (e: React.DragEvent) =>
    dragged.current === null &&
    Array.from(e.dataTransfer.types).includes("Files");

  const viewer = (
    <PhotoViewer
      images={visible.map((v) => ({
        large: v.large,
        thumbnail: v.url,
        alt: v.altText,
      }))}
      current={Math.min(enlarged ?? 0, Math.max(0, visible.length - 1))}
      description={label}
      open={enlarged !== null && visible.length > 0}
      onOpenChange={(v) => {
        if (!v) setEnlarged(null);
      }}
      onSelect={setEnlarged}
    />
  );

  if (readOnly) {
    // El aviso fuera de la lista: un `<p>` dentro de un `<ul>` no es válido.
    return visible.length === 0 ? (
      <p className="text-caption text-ink-secondary">
        El color del que reutiliza las fotos todavía no tiene ninguna.
      </p>
    ) : (
      <>
        <Gallery>
          {visible.map((image, i) => (
            <li key={image.id} className="w-28 sm:w-24">
              <Box>
                <Photo image={image} label={label} />
                {/* Sin arrastre, va un botón de verdad. */}
                <button
                  type="button"
                  onClick={() => setEnlarged(i)}
                  className="absolute inset-0 cursor-zoom-in rounded-panel-image focus-visible:shadow-focus focus-visible:outline-none"
                >
                  <span className="sr-only">
                    Ver más grande la imagen {i + 1} de {label}
                  </span>
                </button>
              </Box>
              <Position i={i} />
            </li>
          ))}
        </Gallery>
        {viewer}
      </>
    );
  }

  return (
    <div
      onDragEnter={(e) => {
        if (hasFiles(e)) setOverZone(true);
      }}
      onDragOver={(e) => {
        // Sin esto el navegador abre el archivo soltado en una pestaña nueva.
        if (hasFiles(e)) e.preventDefault();
      }}
      onDragLeave={(e) => {
        // Pasar de una miniatura a otra también dispara `dragleave`.
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setOverZone(false);
        }
      }}
      onDrop={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setOverZone(false);
        add(Array.from(e.dataTransfer.files));
      }}
      className={cn(
        "flex flex-col gap-2 rounded-panel-card border border-dashed border-transparent p-1 transition-colors",
        overZone ? "border-brand bg-brand-tint" : null,
      )}
    >
      <Gallery>
        {visible.map((image, i) => (
          <li
            key={image.id}
            draggable={!saving}
            onDragStart={(e) => {
              dragged.current = image.id;
              e.dataTransfer.effectAllowed = "move";
              // Firefox no empieza el arrastre sin datos adjuntos.
              e.dataTransfer.setData("text/plain", image.id);
            }}
            onDragOver={(e) => {
              if (dragged.current === null) return;
              e.preventDefault();
              onHover(image.id);
            }}
            onDrop={(e) => {
              if (dragged.current === null) return;
              e.preventDefault();
              onDrop();
            }}
            onDragEnd={onDrop}
            className="w-28 sm:w-24"
          >
            {/* `onClick` del recuadro y no un `<button>`: Firefox no arranca
                un arrastre desde un botón. El teclado usa el menú. */}
            <Box
              className="cursor-zoom-in active:cursor-grabbing"
              onClick={(e) => {
                // Los clics del menú burbujean hasta acá aunque se dibuje en
                // un portal.
                if ((e.target as Element).closest("button, [role='menu']")) {
                  return;
                }
                setEnlarged(i);
              }}
            >
              <Photo image={image} label={label} />

              {/* Encima y no debajo: debajo quedaba más cerca de la foto
                  siguiente. */}
              <DropdownMenu>
                <DropdownMenuTrigger
                  disabled={saving}
                  className="absolute right-0.5 top-0.5 grid size-11 place-items-center rounded-panel-control text-ink-secondary transition-colors hover:text-ink disabled:opacity-40 sm:size-9"
                >
                  {/* Con borde: sobre una foto clara, el chip desaparece. */}
                  <span className="grid size-7 place-items-center rounded-panel-control border border-border bg-surface/85 shadow-sm backdrop-blur-sm">
                    <MoreVertical aria-hidden className="size-4" />
                  </span>
                  <span className="sr-only">
                    Opciones de la imagen {i + 1} de {label}
                  </span>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setEnlarged(i)}>
                    <Maximize2 aria-hidden />
                    Ver más grande
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    disabled={i === 0}
                    onSelect={() => makePrimary(image.id)}
                  >
                    <Star aria-hidden />
                    Hacer principal
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={i === 0}
                    onSelect={() => move(image.id, -1)}
                  >
                    <MoveLeft aria-hidden />
                    Mover antes
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={i === visible.length - 1}
                    onSelect={() => move(image.id, 1)}
                  >
                    <MoveRight aria-hidden />
                    Mover después
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() => deleteItem(image.id)}
                    className="text-danger focus:text-danger"
                  >
                    <Trash2 aria-hidden />
                    Borrar
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </Box>

            <Position i={i} />
          </li>
        ))}

        {uploading.map((s) => (
          <li key={s.key} className="w-28 sm:w-24">
            <Box>
              {/* `unoptimized`: `next/image` no puede buscar un `blob:`. */}
              <Image
                src={s.preview}
                alt=""
                width={96}
                height={96}
                unoptimized
                className="size-full object-contain p-1 opacity-60"
              />
              <div
                role="progressbar"
                aria-valuenow={s.percent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`Subiendo ${s.name}`}
                className="absolute inset-x-0 bottom-0 h-1 bg-surface-sunken"
              >
                <div
                  className="h-full bg-brand transition-[width] duration-150"
                  style={{ width: `${s.percent}%` }}
                />
              </div>
            </Box>
            <p className="mt-1 truncate text-caption tabular-nums text-ink-secondary">
              {s.phase === "subiendo" ? `${s.percent}%` : "Optimizando…"}
            </p>
          </li>
        ))}

        {space > 0 ? (
          <li className="w-28 sm:w-24">
            <button
              type="button"
              // Adonde lleva el foco agregar un color.
              data-agregar-fotos
              onClick={() => fileField.current?.click()}
              className="grid aspect-square w-full place-items-center gap-1 rounded-panel-image border border-dashed border-border-strong text-ink-secondary transition-colors hover:border-brand hover:text-brand"
            >
              <ImagePlus aria-hidden className="size-5" />
              <span className="text-caption">Agregar</span>
              <span className="sr-only">imágenes a {label}</span>
            </button>
            <p className="mt-1 text-caption text-ink-secondary">
              {space === 1 ? "Queda 1" : `Quedan ${space}`}
            </p>
          </li>
        ) : null}
      </Gallery>

      {/* `sr-only` y no `display:none`, que lo sacaría de los lectores. */}
      <input
        ref={fileField}
        type="file"
        multiple
        accept={ACCEPTED_TYPES.join(",")}
        aria-label={`Imágenes para ${label}`}
        // Se llega por el botón «Agregar».
        tabIndex={-1}
        className="sr-only"
        onChange={(e) => {
          add(Array.from(e.target.files ?? []));
          // Sin esto, elegir el mismo archivo otra vez no dispara `change`.
          e.target.value = "";
        }}
      />

      {/* Qué entra se explica una vez, arriba de la sección. */}
      <FieldError>{error}</FieldError>

      {viewer}
    </div>
  );
}

function Gallery({ children }: { children: React.ReactNode }) {
  return <ul className="flex flex-wrap items-start gap-2">{children}</ul>;
}

function Position({ i }: { i: number }) {
  return i === 0 ? (
    <Badge tone="brand" className="mt-1">
      Principal
    </Badge>
  ) : (
    <p className="mt-1 pl-1 text-caption tabular-nums text-ink-secondary">
      {i + 1}
    </p>
  );
}

function Box({
  children,
  className,
  onClick,
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
}) {
  return (
    <div
      onClick={onClick}
      className={cn(
        "relative aspect-square w-full overflow-hidden rounded-panel-image border border-border bg-logo-chip",
        className,
      )}
    >
      {children}
    </div>
  );
}

function Photo({ image, label }: { image: VariantImage; label: string }) {
  return (
    <Image
      src={image.url}
      // Sin alternativo propio: el nombre del color ya está escrito al lado.
      alt={image.altText ?? ""}
      width={96}
      height={96}
      // Una `<img>` arrastrada adjunta su archivo: ver `hasFiles`.
      draggable={false}
      className="size-full object-contain p-1"
      title={label}
    />
  );
}
