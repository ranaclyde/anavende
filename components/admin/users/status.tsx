import { Badge } from "@/components/ui/badge";
import type { UserRole } from "@/modules/users/admin/queries";

/**
 * Las etiquetas de un usuario en el panel — DR §6.4. Solo se etiqueta la
 * excepción: «Comprador» repetido en cada fila es ruido.
 */
export function UserRoleBadge({ role }: { role: UserRole }) {
  if (role !== "admin") return null;
  return <Badge tone="brand">Administradora</Badge>;
}

/**
 * El estado de la cuenta. Bloqueado y dado de baja son dos etiquetas
 * (RN-13). «Baja pedida» es `warning`: la cuenta sigue activa, esperando que
 * alguien la ejecute.
 */
export function UserStatusBadge({
  banned,
  closureRequested,
  closed,
}: {
  banned: boolean;
  closureRequested: boolean;
  closed: boolean;
}) {
  return (
    <>
      {banned ? <Badge tone="danger">Bloqueado</Badge> : null}
      {closed ? <Badge tone="neutral">Dado de baja</Badge> : null}
      {closureRequested ? <Badge tone="warning">Baja pedida</Badge> : null}
    </>
  );
}
