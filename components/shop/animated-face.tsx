import { Blobatar } from "blobatar/react";

import { Avatar, AVATAR_SIZE_CLASSES } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { avatarUrlFor } from "@/modules/media/upload";

/**
 * La cara de una cuenta, con el blobatar que se mueve al pasar el mouse por
 * el control que la contiene (`data-anima-cara`, regla en `globals.css`).
 *
 * Componente de servidor a propósito: el `:hover` no entra a un `<img>`, así
 * que va como SVG en la página, y al navegador no le llega la biblioteca.
 */
export function AnimatedFace({
  account,
  size = 32,
  eager = false,
}: {
  account: { id: string; avatarKey: string | null };
  size?: keyof typeof AVATAR_SIZE_CLASSES;
  eager?: boolean;
}) {
  const photo = avatarUrlFor(account.avatarKey);
  if (photo) return <Avatar src={photo} size={size} eager={eager} />;

  // El círculo lo pone el `span`: el dibujo crece al moverse y no se sale.
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 overflow-hidden rounded-pill ring-1 ring-border",
        AVATAR_SIZE_CLASSES[size],
      )}
    >
      <Blobatar
        name={account.id}
        background="square"
        animate="hover"
        focusable="false"
        className="size-full"
      />
    </span>
  );
}
