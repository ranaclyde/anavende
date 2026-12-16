import { Skeleton } from "@/components/ui/skeleton";

/**
 * Cubre solo los hijos del layout: el encabezado, las solapas y quién vende
 * no esperan. Ocupa la columna del texto, al lado de quién vende.
 */
export default function LegalLoading() {
  return (
    <div className="flex flex-col gap-4 rounded-panel-card border border-border bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Skeleton className="h-6 w-48" />
          {/* La fecha pasa a dos renglones en el teléfono. */}
          <Skeleton className="h-5 w-64 max-w-full max-sm:h-10" />
        </div>
        <Skeleton className="h-8 w-36 rounded-panel-control max-md:h-11" />
      </div>

      {/* `mb-4`: el aviso de error, vacío, igual suma su separación. */}
      <div className="mb-4 overflow-hidden rounded-panel-control border border-border">
        <div className="h-10 border-b border-border bg-surface-sunken max-md:h-13" />
        <Skeleton className="h-[70vh] w-full rounded-none" />
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
        <Skeleton className="mr-auto h-5 w-20" />
        <Skeleton className="h-10 w-36 rounded-panel-control max-md:h-11" />
      </div>
    </div>
  );
}
