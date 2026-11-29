"use client";

import { ScreenError } from "@/components/ui/screen-error";

/** Dentro del layout de la tienda: el fallo sale con el encabezado puesto. */
export default function ShopError(props: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <ScreenError {...props} start={{ href: "/", text: "Volver al inicio" }} />
  );
}
