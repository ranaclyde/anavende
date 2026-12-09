"use client";

import {
  ArrowRight,
  DoorClosedLocked,
  Lock,
  LockOpen,
  Store,
} from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";

import { SectionCard } from "@/components/admin/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { setMaintenanceMode } from "@/modules/settings/actions";

/**
 * Modo mantenimiento. El estado sale de la página y no de un `useState`: la
 * acción revalida todo el sitio. Cerrar pide confirmación y reabrir no.
 */
export function MaintenanceMode({
  isActive,
}: {
  /** `null` = la configuración nunca se guardó y no hay fila donde anotarlo. */
  isActive: boolean | null;
}) {
  const closed = isActive === true;

  return (
    <SectionCard
      id="mantenimiento-titulo"
      title="Tienda"
      badges={
        /* Con texto, no solo color (§9). Se omite sin fila: la frase de abajo
           lo explica. */
        isActive === null ? null : closed ? (
          <Badge tone="warning">
            <Lock aria-hidden />
            Cerrada al público
          </Badge>
        ) : (
          <Badge tone="success">
            <LockOpen aria-hidden />
            Abierta
          </Badge>
        )
      }
      hint={
        closed
          ? "Abrila cuando termines los cambios."
          : "Cerrala mientras hacés cambios."
      }
    >
      <ShopSwitch isActive={isActive} />
    </SectionCard>
  );
}

/**
 * La tienda en «Tu tienda», en el inicio del panel: el mismo interruptor que
 * en Configuración, en un renglón. El ícono cambia de forma, no solo de color.
 */
export function ShopStatus({ isActive }: { isActive: boolean | null }) {
  const closed = isActive === true;
  const Icon = closed ? DoorClosedLocked : Store;

  // Con `flex-wrap`: si aparece un error, el botón y su mensaje bajan en vez
  // de aplastar el estado.
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 flex-1 basis-36 items-center gap-3">
        <span
          aria-hidden
          className={`flex size-8 shrink-0 items-center justify-center rounded-pill ${
            closed
              ? "bg-warning-tint text-warning"
              : "bg-success-tint text-success"
          }`}
        >
          <Icon className="size-4" />
        </span>
        <div className="flex min-w-0 flex-col">
          <p className="text-body-sm font-medium text-ink">
            {closed ? "Cerrada al público" : "Abierta al público"}
          </p>
          <p className="text-caption text-ink-secondary">
            {closed
              ? "Ven «Volvemos en un rato». Vos la ves normal."
              : "Se puede ver y comprar."}
          </p>
        </div>
      </div>

      {/* Sin fila de configuración, se manda a donde se resuelve. */}
      {isActive === null ? (
        <Button asChild variant="secondary" size="sm">
          <Link href="/admin/configuracion">
            Configurar
            <span className="sr-only">{" la tienda para poder cerrarla"}</span>
            <ArrowRight aria-hidden />
          </Link>
        </Button>
      ) : (
        <ShopSwitch isActive={isActive} compact />
      )}
    </div>
  );
}

/** El botón, su confirmación y su error, compartidos por Configuración y el inicio. */
function ShopSwitch({
  isActive,
  compact = false,
}: {
  isActive: boolean | null;
  /** En el inicio: botón chico y el verbo solo a la vista; el nombre entero se lee igual. */
  compact?: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const change = (next: boolean) => {
    setConfirming(false);
    setError(null);
    startTransition(async () => {
      const r = await setMaintenanceMode({ enabled: next });
      if (!r.ok) setError(r.message);
    });
  };

  const closed = isActive === true;

  return (
    <div
      className={`flex flex-col items-start gap-2 ${compact ? "shrink-0" : ""}`}
    >
      {error === null ? null : (
        <p
          role="alert"
          className={`text-body-sm text-danger ${compact ? "max-w-60" : ""}`}
        >
          {error}
        </p>
      )}

      {closed ? (
        <Button
          variant="secondary"
          size={compact ? "sm" : "md"}
          loading={isPending}
          loadingLabel="Abriendo la tienda"
          onClick={() => change(false)}
        >
          <LockOpen aria-hidden />
          {compact ? (
            <>
              Abrir<span className="sr-only"> la tienda</span>
            </>
          ) : (
            "Volver a abrir la tienda"
          )}
        </Button>
      ) : (
        <Button
          variant="secondary"
          size={compact ? "sm" : "md"}
          loading={isPending}
          loadingLabel="Cerrando la tienda"
          disabled={isActive === null}
          aria-describedby={
            isActive === null ? "mantenimiento-sin-configurar" : undefined
          }
          onClick={() => setConfirming(true)}
        >
          <Lock aria-hidden />
          {compact ? (
            <>
              Cerrar<span className="sr-only"> la tienda al público</span>
            </>
          ) : (
            "Cerrar la tienda al público"
          )}
        </Button>
      )}

      {/* §8: lo deshabilitado dice por qué, escrito y no en un `title`. */}
      {isActive === null ? (
        <p
          id="mantenimiento-sin-configurar"
          className="text-caption text-ink-secondary"
        >
          Guardá primero la configuración de arriba: hasta que exista, no hay
          dónde anotar que la tienda está cerrada.
        </p>
      ) : null}

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Cerrar la tienda al público?</DialogTitle>
            <DialogDescription>
              Quien entre va a ver «Volvemos en un rato» hasta que la vuelvas a
              abrir, y nadie va a poder registrarse. Vos la seguís viendo
              normal. Puede tardar unos segundos en notarse.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              Cancelar
            </Button>
            {/* `destructive-solid`, como todo lo que saca algo de circulación (§6.3). */}
            <Button variant="destructive-solid" onClick={() => change(true)}>
              Cerrar la tienda
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
