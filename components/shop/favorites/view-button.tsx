"use client";

import { LayoutGrid, List } from "lucide-react";
import { useTransition } from "react";

import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { chooseFavoritesView } from "@/modules/users/favorites/actions";
import type { FavoritesView } from "@/modules/users/favorites/schemas";

/**
 * Muestra la vista a la que lleva, no la actual. Si la acción falla no se dice
 * nada a propósito: la vista queda como estaba y se puede volver a probar.
 */
export function ViewToggleButton({ view }: { view: FavoritesView }) {
  const [isPending, startTransition] = useTransition();

  const other = view === "lista" ? "tarjetas" : "lista";
  const label = other === "tarjetas" ? "Ver como tarjetas" : "Ver como lista";
  const Icon = other === "tarjetas" ? LayoutGrid : List;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="secondary"
          size="icon"
          loading={isPending}
          loadingLabel="Cambiando la vista"
          onClick={() =>
            startTransition(async () => {
              await chooseFavoritesView({ view: other });
            })
          }
        >
          <Icon aria-hidden className="size-5" />
          <span className="sr-only">{label}</span>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
