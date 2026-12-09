import { HeaderSkeleton } from "@/components/admin/header";
import { Skeleton } from "@/components/ui/skeleton";

const CARD =
  "flex flex-col gap-4 rounded-panel-card border border-border bg-surface p-4";

/**
 * La forma del inicio (`page.tsx`). Los tres renglones de «Para hacer» son el
 * máximo: si no hay nada, el bloque real es una línea, pero encoger mueve menos
 * lo de abajo que crecer.
 */
export default function AdminLoading() {
  return (
    <div className="flex w-full flex-col gap-6">
      <HeaderSkeleton title="w-36" subtitle="w-36" />

      {/* Este mes: el título y las cuatro cifras */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-8 w-28 rounded-panel-control" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="flex flex-col gap-1 rounded-panel-card border border-border bg-surface p-4"
            >
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="my-0.5 h-7 w-28" />
              <Skeleton className="h-3.5 w-full" />
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3 xl:items-start">
        {/* Para hacer: número grande, frase y «Ver» */}
        <section className={CARD}>
          <Skeleton className="h-6 w-28" />
          <div className="flex flex-col divide-y divide-border">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
              >
                <Skeleton className="h-7 w-8 shrink-0" />
                <Skeleton className="h-4 flex-1" />
                <Skeleton className="h-8 w-14 shrink-0 rounded-panel-control" />
              </div>
            ))}
          </div>
        </section>

        {/* Crear: ícono y dos renglones */}
        <section className={CARD}>
          <Skeleton className="h-6 w-16" />
          <div className="flex flex-col">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex min-h-11 items-center gap-3 py-1.5">
                <Skeleton className="size-8 shrink-0 rounded-panel-control" />
                <div className="flex flex-1 flex-col gap-1">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-3.5 w-48 max-w-full" />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Tu tienda: dos renglones con su botón */}
        <section className={CARD}>
          <Skeleton className="h-6 w-24" />
          <div className="flex flex-col divide-y divide-border">
            {Array.from({ length: 2 }).map((_, i) => (
              <div
                key={i}
                className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
              >
                <Skeleton className="size-8 shrink-0 rounded-pill" />
                <div className="flex flex-1 flex-col gap-1">
                  <Skeleton className="h-4 w-36" />
                  <Skeleton className="h-3.5 w-44 max-w-full" />
                </div>
                <Skeleton className="h-8 w-20 shrink-0 rounded-panel-control" />
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Vendido por día */}
      <section className={CARD}>
        <Skeleton className="h-6 w-44" />
        <Skeleton className="h-48 w-full" />
      </section>
    </div>
  );
}
