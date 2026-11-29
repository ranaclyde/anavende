import { Skeleton } from "@/components/ui/skeleton";

/**
 * Lo usan el alta y la edición. Copia la tarjeta de `formulario.tsx` con su
 * alto real: si el formulario cambia, cambia esto también.
 */
export function ProductFormSkeleton() {
  return (
    <section className="flex flex-col gap-4 rounded-panel-card border border-border bg-surface p-4">
      {/* Datos: nombre, marca y categoría. */}
      <Skeleton className="h-6 w-40" />
      <Field label="w-20" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="w-16" />
        <Field label="w-20" />
      </div>

      {/* Precio y descuento. */}
      <Section title="w-20">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="w-14" />
          <Field label="w-28" hint />
        </div>
        <Skeleton className="h-14 w-full rounded-panel-card" />
      </Section>

      {/* Descripción. */}
      <Section title="w-32" hint>
        <div className="overflow-hidden rounded-panel-control border border-border">
          <div className="h-11 border-b border-border bg-surface-sunken" />
          <Skeleton className="h-48 w-full rounded-none" />
        </div>
      </Section>

      {/* Publicación: activo y destacado, cada una con su ayuda. */}
      <Section title="w-28">
        {["w-44", "w-36"].map((width) => (
          <div key={width} className="flex items-start gap-3">
            <Skeleton className="mt-0.5 size-5 shrink-0 rounded-panel-control" />
            <div className="flex flex-1 flex-col gap-0.5">
              <Skeleton className={`h-5 ${width}`} />
              <Skeleton className="h-4 w-full max-w-96" />
            </div>
          </div>
        ))}
      </Section>

      <div className="flex items-center justify-end gap-3 border-t border-border pt-4">
        <Skeleton className="h-10 w-24 rounded-panel-control" />
        <Skeleton className="h-10 w-36 rounded-panel-control" />
      </div>
    </section>
  );
}

function Section({
  title,
  hint,
  children,
}: {
  /** Clase de ancho del título fantasma. */
  title: string;
  hint?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 border-t border-border pt-4">
      <div className="flex flex-col gap-1">
        <Skeleton className={`h-5 ${title}`} />
        {hint ? <Skeleton className="h-5 w-full max-w-96" /> : null}
      </div>
      {children}
    </div>
  );
}

function Field({ label, hint }: { label: string; hint?: boolean }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Skeleton className={`h-5 ${label}`} />
      <Skeleton className="h-10 w-full rounded-panel-control" />
      {hint ? <Skeleton className="h-4 w-full max-w-72" /> : null}
    </div>
  );
}
