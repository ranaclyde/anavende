"use client";

import Image from "next/image";
import { useState } from "react";

import { Avatar } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/**
 * La foto de una cuenta, ampliada sin salir de la ficha. A 256px y no más: es
 * la única versión que se guarda (`AVATAR_SIZES`). Solo con foto propia.
 */
export function EnlargedPhoto({ src, name }: { src: string; name: string }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Ver la foto"
        className="shrink-0 cursor-zoom-in rounded-pill transition-opacity duration-150 hover:opacity-85"
      >
        <Avatar src={src} tamano={64} arriba />
        <span className="sr-only">Ver la foto de {name}</span>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xs">
          <DialogHeader>
            <DialogTitle>Foto de {name}</DialogTitle>
          </DialogHeader>
          <Image
            src={src}
            alt={`Foto de perfil de ${name}`}
            width={256}
            height={256}
            unoptimized
            className="mx-auto size-64 max-w-full rounded-panel-image bg-surface-sunken object-cover ring-1 ring-border"
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
