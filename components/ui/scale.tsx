"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Escala de densidad, tienda o panel (DR §4), y modo oscuro, que solo tiene
 * el panel (DR §3.2). Lo que Radix saca por portal a `document.body` queda
 * fuera de los atributos de la raíz del panel; el contexto los lleva hasta
 * ahí para que el contenido los repita.
 */

type Scale = "tienda" | "admin";
export type Theme = "light" | "dark";

type FrameAttributes = {
  "data-scale"?: "admin";
  "data-theme"?: "dark";
};

const FrameContext = React.createContext<FrameAttributes>({});

/** Pone los atributos y provee el contexto juntos, para que no discrepen. */
export function ScaleFrame({
  scale,
  theme = "light",
  className,
  children,
  ...props
}: React.ComponentProps<"div"> & { scale: Scale; theme?: Theme }) {
  const attributes = React.useMemo<FrameAttributes>(
    () => ({
      "data-scale": scale === "admin" ? "admin" : undefined,
      "data-theme": theme === "dark" ? "dark" : undefined,
    }),
    [scale, theme],
  );

  return (
    <FrameContext value={attributes}>
      <div {...attributes} className={cn(className)} {...props}>
        {children}
      </div>
    </FrameContext>
  );
}

/** Los atributos que tiene que repetir un contenido que viaja en un portal. */
export function useFrameAttributes(): FrameAttributes {
  return React.useContext(FrameContext);
}
