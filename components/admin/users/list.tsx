import { ChevronRight } from "lucide-react";
import Link from "next/link";

import {
  UserStatusBadge,
  UserRoleBadge,
} from "@/components/admin/users/status";
import { AdminEmpty } from "@/components/admin/empty";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { shortDate } from "@/lib/dates";
import {
  EMPTY_FILTERS,
  hasFilters,
  filtersUrl,
  type UserFilters,
} from "@/modules/users/admin/filters";
import type { ListedUser } from "@/modules/users/admin/queries";

/**
 * Listado de usuarios — RF-26. Componente de servidor: lo que se le puede
 * hacer a una cuenta vive en su ficha.
 */
export function UserList({
  users,
  filters,
}: {
  users: ListedUser[];
  filters: UserFilters;
}) {
  if (users.length === 0) return <NoResults filters={filters} />;

  return (
    <>
      {/* Escritorio */}
      <div className="hidden overflow-hidden rounded-panel-card border border-border bg-surface md:block">
        <Table className="table-fixed">
          <TableHeader>
            <TableRow className="hover:bg-surface-sunken">
              {/* Las fijas, al ancho de lo que llevan: así el nombre y el
                  email no se cortan en una tablet. */}
              <TableHead>Nombre</TableHead>
              <TableHead className="w-40">Teléfono</TableHead>
              <TableHead className="w-44">Rol y estado</TableHead>
              <TableHead data-align="right" className="w-20">
                Órdenes
              </TableHead>
              <TableHead className="w-28">Alta</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((user) => (
              <TableRow key={user.id}>
                <TableCell>
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar src={user.face} size={32} />
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <Link
                        href={`/admin/usuarios/${user.id}`}
                        className="truncate font-medium text-ink hover:text-brand"
                        title={user.name}
                      >
                        {user.name}
                      </Link>
                      <span
                        className="truncate text-caption text-ink-secondary"
                        title={user.email}
                      >
                        {user.email}
                      </span>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-ink-secondary tabular-nums">
                  {user.phone ?? "Sin teléfono"}
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <UserRoleBadge role={user.role} />
                    <UserStatusBadge
                      banned={user.banned}
                      closureRequested={user.closureRequested}
                      closed={user.closed}
                    />
                  </div>
                </TableCell>
                <TableCell data-align="right">{user.orders}</TableCell>
                <TableCell className="text-ink-secondary tabular-nums">
                  <time dateTime={user.createdAt}>
                    {shortDate(user.createdAt)}
                  </time>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Móvil: la tarjeta entera es el enlace a la ficha. */}
      <ul className="flex flex-col gap-2 md:hidden">
        {users.map((user) => (
          <li key={user.id}>
            <Link
              href={`/admin/usuarios/${user.id}`}
              className="flex items-center gap-3 rounded-panel-card border border-border bg-surface p-3 transition-colors duration-150 hover:bg-surface-sunken"
            >
              <Avatar src={user.face} size={40} className="self-start" />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-body-sm font-medium text-ink">
                    {user.name}
                  </span>
                  <UserRoleBadge role={user.role} />
                  <UserStatusBadge
                    banned={user.banned}
                    closureRequested={user.closureRequested}
                    closed={user.closed}
                  />
                </div>
                <span className="truncate text-caption text-ink-secondary">
                  {user.email}
                </span>
                <span className="text-caption text-ink-secondary tabular-nums">
                  {user.phone ?? "Sin teléfono"} ·{" "}
                  {user.orders === 1 ? "1 orden" : `${user.orders} órdenes`}
                </span>
              </div>
              <ChevronRight aria-hidden className="size-4 text-ink-tertiary" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Sin resultados (§8): se repite lo buscado para ver el error de tipeo. */
function NoResults({ filters }: { filters: UserFilters }) {
  return (
    <AdminEmpty
      title={
        filters.q
          ? `No encontramos a nadie para «${filters.q}».`
          : "Nadie coincide con los filtros."
      }
      action={
        hasFilters(filters) ? (
          <Button asChild variant="secondary" size="sm">
            <Link href={filtersUrl(EMPTY_FILTERS)}>Limpiar todo</Link>
          </Button>
        ) : null
      }
    >
      {hasFilters(filters)
        ? "Probá con menos filtros, o revisá cómo quedó escrito."
        : null}
    </AdminEmpty>
  );
}
