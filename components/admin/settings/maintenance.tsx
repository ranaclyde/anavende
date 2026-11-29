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
 * La tienda en el inicio del panel: el mismo interruptor que en
 * Configuración, en un renglón. El ícono cambia de forma, no solo de color.
 */
export function ShopOnDashboard({ isActive }: { isActive: boolean | null }) {
  const closed = isActive === true;
  const Icon = closed ? DoorClosedLocked : Store;

  return (
    <section
      aria-labelledby="tienda-estado"
      className="flex flex-col gap-3 rounded-panel-card border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className={`flex size-10 shrink-0 items-center justify-center rounded-pill ${
            closed
              ? "bg-warning-tint text-warning"
              : "bg-success-tint text-success"
          }`}
        >
          <Icon className="size-5" />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id="tienda-estado" className="text-body font-medium text-ink">
            {closed
              ? "La tienda está cerrada al público"
              : "La tienda está abierta"}
          </h2>
          <p className="text-body-sm text-ink-secondary">
            {closed
              ? "Los compradores ven «Volvemos en un rato». Vos la seguís viendo normal."
              : "Los compradores la pueden ver y comprar."}
          </p>
        </div>
      </div>

      {/* Sin fila de configuración, se manda a donde se resuelve. */}
      {isActive === null ? (
        <Button
          asChild
          variant="tertiary"
          size="sm"
          className="self-start sm:self-auto"
        >
          <Link href="/admin/configuracion">
            Guardá la configuración para poder cerrarla
            <ArrowRight aria-hidden />
          </Link>
        </Button>
      ) : (
        <ShopSwitch isActive={isActive} />
      )}
    </section>
  );
}

/** El botón, su confirmación y su error, compartidos por Configuración y el inicio. */
function ShopSwitch({ isActive }: { isActive: boolean | null }) {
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
    <div className="flex flex-col items-start gap-2">
      {error === null ? null : (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      )}

      {closed ? (
        <Button
          variant="secondary"
          loading={isPending}
          loadingLabel="Abriendo la tienda"
          onClick={() => change(false)}
        >
          <LockOpen aria-hidden />
          Volver a abrir la tienda
        </Button>
      ) : (
        <Button
          variant="secondary"
          loading={isPending}
          loadingLabel="Cerrando la tienda"
          disabled={isActive === null}
          aria-describedby={
            isActive === null ? "mantenimiento-sin-configurar" : undefined
          }
          onClick={() => setConfirming(true)}
        >
          <Lock aria-hidden />
          Cerrar la tienda al público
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
