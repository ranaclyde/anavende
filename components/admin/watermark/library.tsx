"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { ImagePlus, Images, Plus, Trash2 } from "lucide-react";
import { useRef, useState, useTransition } from "react";

import { CHECKERBOARD } from "@/components/admin/watermark/types";
import { AdminEmpty } from "@/components/admin/empty";
import { notify, notifyWithCaveat } from "@/components/ui/notice";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { deleteFromLibrary } from "@/modules/watermark/actions";
import type { LibraryImage } from "@/modules/watermark/queries";
import { uploadImage } from "@/modules/media/client";
import { MAX_FILE_SIZE } from "@/modules/media/sizes";

/** Solo las que guardan transparencia: un JPG sería un recuadro blanco. */
const ACCEPTED = ["image/png", "image/webp"];

function rejectionReason(file: File): string | null {
  if (file.type === "image/jpeg") {
    return `«${file.name}» es un JPG, que no tiene fondo transparente. Subila en PNG.`;
  }
  if (!ACCEPTED.includes(file.type)) {
    return `«${file.name}» no es una imagen PNG ni WEBP.`;
  }
  if (file.size > MAX_FILE_SIZE) {
    return `«${file.name}» pesa más de 10 MB. Probá con una más chica.`;
  }
  return null;
}

/**
 * La biblioteca de marcas de agua — RF-39. Las imágenes quedan hasta que se
 * borran a mano: activar o cambiar las capas no las toca.
 */
export function WatermarkLibrary({
  library,
  usedIn,
  onAddLayer,
  moreLayersFit = true,
}: {
  library: LibraryImage[];
  /** Qué capas GUARDADAS usa cada imagen, por id: «1, 3». */
  usedIn: Map<string, number[]>;
  /** Arma una capa con esa imagen; para cambiarla, se quita y se arma otra. */
  onAddLayer?: (imageId: string) => void;
  moreLayersFit?: boolean;
}) {
  const router = useRouter();
  const field = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<LibraryImage | null>(null);
  const [deleting, startTransition] = useTransition();

  async function upload(files: File[]) {
    setError(null);
    const rejection = files.map(rejectionReason).find(Boolean);
    if (rejection) {
      setError(rejection);
      return;
    }

    setUploading(true);
    // De a una: el tope de subidas por minuto es por persona (`/api/admin/upload`).
    for (const file of files) {
      const r = await uploadImage({ destino: "marca-de-agua" }, file);
      if (!r.ok) {
        setError(r.message);
        break;
      }
    }
    setUploading(false);
    router.refresh();
  }

  const empty = library.length === 0;
  const layersOf = toDelete ? (usedIn.get(toDelete.id) ?? []) : [];

  function deleteItem(image: LibraryImage) {
    setToDelete(null);
    startTransition(async () => {
      const r = await deleteFromLibrary({ id: image.id });
      if (!r.ok) {
        setError(r.message);
        return;
      }
      if (r.data.turnedOff) {
        notifyWithCaveat(
          `Borramos «${image.name}». Era la única capa, así que la marca de agua quedó desactivada.`,
        );
      } else {
        notify(`Borramos «${image.name}».`);
      }
    });
  }

  const uploadButton = (
    <Button
      variant="secondary"
      size={empty ? "md" : "sm"}
      loading={uploading}
      loadingLabel="Subiendo"
      onClick={() => field.current?.click()}
    >
      <ImagePlus aria-hidden />
      Subir imagen
    </Button>
  );

  const input = (
    <input
      ref={field}
      type="file"
      accept={ACCEPTED.join(",")}
      multiple
      hidden
      onChange={(e) => {
        const files = Array.from(e.target.files ?? []);
        e.target.value = "";
        if (files.length > 0) void upload(files);
      }}
    />
  );

  const notice =
    error === null ? null : (
      <p role="alert" className="text-body-sm text-danger">
        {error}
      </p>
    );

  // Sin ninguna imagen, la pantalla es solo esto.
  if (empty) {
    return (
      <section aria-label="Imágenes" className="flex flex-col gap-3">
        {input}
        <AdminEmpty
          as="h2"
          icon={Images}
          title="Empezá por subir tu marca"
          action={uploadButton}
        >
          Tu logo, o la plantilla con el nombre de la tienda repetido, en PNG o
          WEBP con fondo transparente: lo que no es transparente tapa la foto.
        </AdminEmpty>
        {notice}
      </section>
    );
  }

  return (
    <section aria-labelledby="marca-imagenes" className="flex flex-col gap-3">
      {input}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="marca-imagenes" className="text-body font-medium text-ink">
            Imágenes
          </h2>
          <p className="text-body-sm text-ink-secondary">
            PNG o WEBP con fondo transparente. Quedan hasta que las borres.
          </p>
        </div>
        {uploadButton}
      </div>

      {notice}

      <ul className="flex flex-wrap gap-3">
        {library.map((image) => {
          const used = usedIn.get(image.id);
          return (
            <li key={image.id} className="flex w-24 flex-col gap-1">
              <div
                className="relative grid aspect-square place-items-center overflow-hidden rounded-panel-image border border-border p-2"
                style={CHECKERBOARD}
              >
                <Image
                  src={image.url}
                  alt=""
                  width={image.width}
                  height={image.height}
                  sizes="96px"
                  className="max-h-full w-auto object-contain"
                />
              </div>
              <div className="flex items-start gap-0.5">
                <p className="flex min-w-0 flex-1 flex-col">
                  <span
                    className="truncate text-caption text-ink"
                    title={image.name}
                  >
                    {image.name}
                  </span>
                  <span className="text-caption text-ink-secondary">
                    {used ? `Capa ${used.join(" y ")}` : "Sin usar"}
                  </span>
                </p>
                <Button
                  variant="destructive-ghost"
                  size="icon"
                  disabled={deleting}
                  onClick={() => setToDelete(image)}
                  title="Borrar"
                  className="-mr-2 -mt-1 shrink-0"
                >
                  <Trash2 aria-hidden />
                  <span className="sr-only">Borrar «{image.name}»</span>
                </Button>
              </div>
              {onAddLayer ? (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!moreLayersFit}
                  onClick={() => onAddLayer(image.id)}
                  className="w-full"
                >
                  <Plus aria-hidden />
                  <span>
                    <span className="sr-only">Agregar una </span>
                    Capa
                    <span className="sr-only"> con «{image.name}»</span>
                  </span>
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>

      <Dialog
        open={toDelete !== null}
        onOpenChange={(open) => (open ? null : setToDelete(null))}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Borrar «{toDelete?.name}»</DialogTitle>
            <DialogDescription>
              {layersOf.length === 0
                ? "Se borra de la biblioteca. Las fotos que ya la llevan no cambian."
                : `La usa ${layersOf.length === 1 ? `la capa ${layersOf[0]}` : `las capas ${layersOf.join(" y ")}`}, que se va${layersOf.length === 1 ? "" : "n"} con ella. Las fotos que ya la llevan no cambian.`}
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
              Borrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
