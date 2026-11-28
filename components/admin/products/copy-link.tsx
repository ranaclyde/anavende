"use client";

import { Link2 } from "lucide-react";

import { notify, notifyWithCaveat } from "@/components/ui/notice";
import { Button } from "@/components/ui/button";

/**
 * Dibujarlo solo con el producto activo: uno inactivo da 404 a quien reciba el
 * enlace. Sin contexto seguro (la tienda por IP en la LAN) no hay
 * portapapeles, y el fallo se dice.
 */
export function CopyLink({ url }: { url: string }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      notify("Copiaste el enlace del producto.");
    } catch {
      notifyWithCaveat("No pudimos copiarlo. El enlace es: " + url);
    }
  }

  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      onClick={() => void copy()}
    >
      <Link2 aria-hidden />
      Copiar enlace
    </Button>
  );
}
