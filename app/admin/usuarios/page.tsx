import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { EncabezadoDePanel } from "@/components/admin/encabezado";
import { PaginacionDelPanel } from "@/components/admin/paginacion";
import { BarraDeFiltros } from "@/components/admin/usuarios/filtros";
import { ListadoDeUsuarios } from "@/components/admin/usuarios/listado";
import { SolapasDeEstadoDeCuenta } from "@/components/admin/usuarios/solapas";
import { Button } from "@/components/ui/button";
import {
  PAGE_SIZE,
  readFilters,
  filtersUrl,
  type SearchParamsRecord,
} from "@/modules/users/admin/filters";
import { countByStatus, listUsers } from "@/modules/users/admin/queries";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Usuarios" };

/**
 * Compradores y administradoras en la misma lista (RF-26). No hay «eliminar»:
 * un comprador con órdenes no se borra (§5.6).
 */
export default async function UsuariosDelPanel({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  await requireAdmin();

  const filtros = readFilters(await searchParams);
  const [{ users, total }, conteo] = await Promise.all([
    listUsers(filtros),
    countByStatus(),
  ]);

  const paginas = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (filtros.page > paginas) {
    redirect(filtersUrl({ ...filtros, page: paginas }));
  }

  return (
    <div className="flex flex-col gap-4">
      <EncabezadoDePanel
        titulo="Usuarios"
        bajada="Quién compra, quién entra al panel, y en qué estado está cada cuenta."
        acciones={
          <Button asChild variant="brand" size="sm">
            <Link href="/admin/usuarios/nuevo">
              <Plus aria-hidden />
              Nueva cuenta
            </Link>
          </Button>
        }
      />

      <SolapasDeEstadoDeCuenta filtros={filtros} conteo={conteo} />
      <BarraDeFiltros filtros={filtros} total={total} porPagina={PAGE_SIZE} />
      <ListadoDeUsuarios usuarios={users} filtros={filtros} />
      <PaginacionDelPanel
        pagina={filtros.page}
        paginas={paginas}
        href={(n) => filtersUrl({ ...filtros, page: n })}
      />
    </div>
  );
}
