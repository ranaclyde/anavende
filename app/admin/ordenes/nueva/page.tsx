import type { Metadata } from "next";

import { AdminHeader } from "@/components/admin/header";
import { ManualOrderCreate } from "@/components/admin/orders/new/create";
import { GuidedHints, type HintStep } from "@/components/ui/guided-hints";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Nueva orden" };

const PASOS_DE_LA_ORDEN_NUEVA: HintStep[] = [
  {
    element: "agregar-productos",
    title: "Lo que vendiste",
    text: "Buscalo por nombre o marca. Si vendiste más de lo que figura en stock, igual la podés cargar como finalizada.",
  },
  {
    element: "como-queda",
    title: "¿Ya la entregaste?",
    text: "Si falta entregar, cobrar o cerrar el precio, dejala activa: así la podés ajustar. Una finalizada ya no se edita.",
  },
];

/**
 * Venta fuera de la web (RF-24). No trae datos: catálogo y compradores se
 * buscan mientras se escribe, para no mandar el catálogo entero al navegador.
 */
export default async function NuevaOrden() {
  await requireAdmin();

  return (
    <div className="flex w-full max-w-admin-form flex-col gap-4">
      <AdminHeader
        title="Nueva orden"
        subtitle="Para las ventas por WhatsApp, por teléfono o en persona."
        back={{ href: "/admin/ordenes", label: "Órdenes" }}
        actions={
          <GuidedHints
            id="panel-orden-nueva"
            hintSteps={PASOS_DE_LA_ORDEN_NUEVA}
            size="sm"
          />
        }
      />

      <ManualOrderCreate />
    </div>
  );
}
