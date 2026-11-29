"use client";

import { useState } from "react";
import { Download } from "lucide-react";

import { Button } from "@/components/ui/button";

/**
 * Con `fetch` y no con un enlace: el zip tarda unos segundos en armarse, y así
 * el botón muestra que trabaja y un fallo se dice en vez de bajar un archivo
 * roto. El error lo pinta quien lo usa.
 */
export function DownloadPhotos({
  productId,
  onFail,
}: {
  productId: string;
  /** `null` = se limpia el error anterior al reintentar. */
  onFail: (message: string | null) => void;
}) {
  const [movingDown, setMovingDown] = useState(false);

  const download = async () => {
    setMovingDown(true);
    onFail(null);
    try {
      const response = await fetch(`/api/admin/productos/${productId}/fotos`);
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          message?: string;
        } | null;
        onFail(body?.message ?? "No pudimos armar el zip. Probá de nuevo.");
        return;
      }
      const name =
        /filename="([^"]+)"/.exec(
          response.headers.get("Content-Disposition") ?? "",
        )?.[1] ?? "fotos.zip";
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      link.click();
      // Después del clic: revocarla antes cortaría la descarga en Safari.
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      onFail("No pudimos armar el zip. Revisá la conexión y probá de nuevo.");
    } finally {
      setMovingDown(false);
    }
  };

  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={download}
      loading={movingDown}
      loadingLabel="Armando el zip con las fotos"
    >
      <Download aria-hidden />
      Descargar fotos
    </Button>
  );
}
