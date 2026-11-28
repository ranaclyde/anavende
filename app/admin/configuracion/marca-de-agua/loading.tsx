import { HeaderSkeleton } from "@/components/admin/header";
import { Skeleton } from "@/components/ui/skeleton";

/** La vista previa va al costado en el mismo umbral que la pantalla. */
export default function WatermarkLoading() {
  return (
    <div className="flex w-full flex-col gap-4">
      <HeaderSkeleton title="w-44" subtitle="w-full max-w-lg" />
      <div className="@container w-full max-w-admin-form">
        <div className="grid items-start gap-4 @min-[52rem]:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
          <div className="flex flex-col gap-4">
            <CardSkeleton sizeClass="h-10 w-60" />
            <CardSkeleton sizeClass="h-64 w-full" />
          </div>
          <CardSkeleton sizeClass="aspect-[4/3] w-full" />
        </div>
      </div>
    </div>
  );
}

function CardSkeleton({ sizeClass }: { sizeClass: string }) {
  return (
    <div className="flex flex-col gap-4 rounded-panel-card border border-border bg-surface p-4">
      <div className="flex flex-col gap-1">
        <Skeleton className="h-6 w-28" />
        <Skeleton className="h-5 w-full" />
      </div>
      <Skeleton className={`${sizeClass} rounded-panel-control`} />
    </div>
  );
}
