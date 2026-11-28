import { HeaderSkeleton } from "@/components/admin/header";

import { EsqueletoDeFormularioDeProducto } from "@/components/admin/productos/esqueleto";

export default function CargandoElAlta() {
  return (
    <div className="flex w-full max-w-admin-form flex-col gap-4">
      <HeaderSkeleton title="w-48" subtitle="w-full max-w-xl" back="w-28" />
      <EsqueletoDeFormularioDeProducto />
    </div>
  );
}
