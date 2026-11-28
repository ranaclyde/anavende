"use client";

import { ScreenError } from "@/components/ui/screen-error";

/** Una pantalla del panel que falló, con el menú puesto (§8). */
export default function ErrorDelPanel(props: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <ScreenError
      {...props}
      start={{ href: "/admin", text: "Volver al inicio del panel" }}
    />
  );
}
