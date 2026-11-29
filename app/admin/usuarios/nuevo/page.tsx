import type { Metadata } from "next";

import { AdminHeader } from "@/components/admin/header";
import { CreateUser } from "@/components/admin/users/create";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Nueva cuenta" };

/** Alta de una cuenta, administradora o compradora (RF-26, TS §13.4). */
export default async function NewAccountPage() {
  await requireAdmin();

  return (
    <div className="flex w-full max-w-admin-form flex-col gap-4">
      <AdminHeader
        title="Nueva cuenta"
        subtitle="El usuario recibe un email para configurar su contraseña."
        back={{ href: "/admin/usuarios", label: "Usuarios" }}
      />

      <CreateUser />
    </div>
  );
}
