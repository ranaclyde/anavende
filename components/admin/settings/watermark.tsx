import { ArrowRight, DropletOff, Droplets } from "lucide-react";
import Link from "next/link";

import { SectionCard } from "@/components/admin/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

/**
 * La marca de agua en Configuración — RF-39: el estado y el camino a su
 * pantalla, donde se arma y se activa.
 */
export function WatermarkInSettings({ isActive }: { isActive: boolean }) {
  return (
    <SectionCard
      id="marca-de-agua-titulo"
      title="Marca de agua"
      badges={
        isActive ? (
          <Badge tone="success">
            <Droplets aria-hidden />
            Activada
          </Badge>
        ) : (
          <Badge tone="danger">
            <DropletOff aria-hidden />
            Desactivada
          </Badge>
        )
      }
      hint={
        isActive
          ? "Las fotos nuevas llevan tu marca; las que ya estaban, no."
          : "Tu logo sobre las fotos nuevas, para que no las copien."
      }
    >
      <Button asChild variant="secondary" className="self-start">
        <Link href="/admin/configuracion/marca-de-agua">
          {isActive ? "Cambiar la marca de agua" : "Armar la marca de agua"}
          <ArrowRight aria-hidden />
        </Link>
      </Button>
    </SectionCard>
  );
}

/**
 * La marca de agua en «Tu tienda», en el inicio del panel, con la misma forma
 * que la tienda abierta o cerrada. Lleva a su pantalla: activarla se decide
 * mirando la vista previa.
 */
export function WatermarkStatus({ isActive }: { isActive: boolean }) {
  const Icon = isActive ? Droplets : DropletOff;

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span
          aria-hidden
          className={`flex size-8 shrink-0 items-center justify-center rounded-pill ${
            isActive
              ? "bg-success-tint text-success"
              : "bg-danger-tint text-danger"
          }`}
        >
          <Icon className="size-4" />
        </span>
        <div className="flex min-w-0 flex-col">
          <p className="text-body-sm font-medium text-ink">
            {isActive ? "Marca de agua activada" : "Marca de agua desactivada"}
          </p>
          <p className="text-caption text-ink-secondary">
            {isActive
              ? "Las fotos que subas la llevan."
              : "Las fotos que subas salen sin marca."}
          </p>
        </div>
      </div>

      <Button asChild variant="secondary" size="sm" className="shrink-0">
        <Link href="/admin/configuracion/marca-de-agua">
          {isActive ? "Cambiar" : "Ver"}
          <span className="sr-only">{" la marca de agua"}</span>
          <ArrowRight aria-hidden />
        </Link>
      </Button>
    </div>
  );
}
