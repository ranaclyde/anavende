import Link from "next/link";

import { AdminHeader } from "@/components/admin/header";

/** Lo comparten la página y su esqueleto, para que no salte al cargar. */
export function LegalHeader() {
  return (
    <AdminHeader
      title="Legales"
      subtitle={
        <>
          Páginas legales de la tienda. Los datos de quién vende se cambian en{" "}
          {/* Subrayado: dentro de un texto, el color solo no alcanza (§9). */}
          <Link
            href="/admin/configuracion#quien-vende"
            className="font-medium text-ink underline underline-offset-2 hover:text-brand"
          >
            Configuración
          </Link>
          .
        </>
      }
    />
  );
}
