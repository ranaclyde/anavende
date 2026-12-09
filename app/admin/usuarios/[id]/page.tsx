import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { SectionCard } from "@/components/admin/card";
import { AdminHeader } from "@/components/admin/header";
import { OrderStatusBadge } from "@/components/admin/orders/status";
import { AccountClosure } from "@/components/admin/users/closure";
import { AccountBan } from "@/components/admin/users/ban";
import {
  UserStatusBadge,
  UserRoleBadge,
} from "@/components/admin/users/status";
import { EditUserDetails } from "@/components/admin/users/edit";
import { EnlargedPhoto } from "@/components/admin/users/enlarged-photo";
import { ResetPassword } from "@/components/admin/users/reset-password";
import { EditableUserRole } from "@/components/admin/users/role";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { WhatsAppIcon } from "@/components/ui/whatsapp-icon";
import { dateWithTime, shortDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { getSession, requireAdmin } from "@/lib/session";
import { whatsappLink } from "@/lib/whatsapp";
import {
  countAdmins,
  readAdminUser,
  type StatusChange,
  type AdminUser,
} from "@/modules/users/admin/queries";
import type { AssignableRole } from "@/modules/users/admin/schemas";

type Props = { params: Promise<{ id: string }> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await requireAdmin();
  const { id } = await params;
  if (!UUID.test(id)) return { title: "Usuario" };

  const user = await readAdminUser(id);
  return { title: user ? user.name : "Usuario" };
}

/**
 * Ficha de un usuario (RF-26, RF-27, RF-34). No hay «eliminar» a propósito:
 * un comprador con órdenes no se puede borrar (§5.6).
 */
export default async function AdminUserPage({ params }: Props) {
  await requireAdmin();

  const { id } = await params;

  // Un `id` que no es UUID daría un error de Postgres en vez de un 404.
  if (!UUID.test(id)) notFound();

  // `getSession` está cacheada por petición: el layout ya la pidió.
  const [user, adminCount, session] = await Promise.all([
    readAdminUser(id),
    countAdmins(),
    getSession(),
  ]);

  if (!user) notFound();

  const isMyAccount = session?.profile.id === user.id;

  return (
    <div className="flex flex-col gap-4">
      <AdminHeader
        title={user.name}
        portrait={<Portrait user={user} />}
        back={{ href: "/admin/usuarios", label: "Usuarios" }}
        badges={
          <>
            <UserRoleBadge role={user.role} />
            <UserStatusBadge
              banned={user.banned}
              closureRequested={user.closureRequested}
              closed={user.closed}
            />
            {isMyAccount ? (
              <span className="text-caption text-ink-secondary">(sos vos)</span>
            ) : null}
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {user.phone ? (
              <Button asChild variant="secondary" size="sm">
                <a
                  href={whatsappLink(
                    user.phone,
                    `¡Hola, ${user.firstName}! Te escribo de AnaVende.`,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <WhatsAppIcon className="size-4" />
                  Escribirle por WhatsApp
                </a>
              </Button>
            ) : null}

            <ResetPassword
              id={user.id}
              name={user.firstName}
              email={user.email}
            />
          </div>
        }
      />

      <p className="text-body-sm text-ink-secondary">
        {user.email} · cuenta creada el {shortDate(user.createdAt)}
      </p>

      <div className="flex flex-col gap-4 xl:grid xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
        <div className="flex flex-col gap-4">
          <SectionCard id="datos" title="Datos">
            <EditUserDetails user={user} />
          </SectionCard>

          <UserOrders user={user} />
        </div>

        <div className="flex flex-col gap-4">
          <SectionCard id="rol" title="Rol">
            <EditableUserRole
              id={user.id}
              currentRole={user.role as AssignableRole}
              name={user.firstName}
              isMyAccount={isMyAccount}
              isOnlyAdmin={user.role === "admin" && adminCount <= 1}
            />
          </SectionCard>

          <SectionCard id="estado" title="Estado de la cuenta">
            {user.banned ? (
              <div className="flex flex-col gap-1">
                <p className="text-body-sm text-ink">
                  Bloqueada
                  {user.bannedAt ? ` el ${dateWithTime(user.bannedAt)}` : ""}
                  {user.bannedBy ? ` por ${user.bannedBy}` : ""}.
                </p>
                {/* Un CHECK garantiza el motivo si hay bloqueo (RF-27). */}
                <p className="text-body-sm text-ink-secondary">
                  <span className="text-ink-secondary">Motivo: </span>
                  {user.banReason}
                </p>
                <p className="text-caption text-ink-secondary">
                  No puede entrar, y eso es lo que ve al intentarlo.
                </p>
              </div>
            ) : (
              // Con una baja encima, «compra con normalidad» contradiría al
              // bloque de la baja.
              <p className="text-body-sm text-ink-secondary">
                {user.closed || user.closureRequested
                  ? "No está bloqueada."
                  : "Entra y compra con normalidad."}
              </p>
            )}

            <AccountBan
              id={user.id}
              name={user.firstName}
              banned={user.banned}
              closed={user.closed}
              isMyAccount={isMyAccount}
              isOnlyAdmin={user.role === "admin" && adminCount <= 1}
            />

            <ClosureSection user={user} />
          </SectionCard>

          <StatusHistory changes={user.statusHistory} />
        </div>
      </div>
    </div>
  );
}

/** Con foto propia se amplía al tocarla; el blobatar no es un botón. */
function Portrait({ user }: { user: AdminUser }) {
  if (!user.hasPhoto) return <Avatar src={user.face} size={64} eager />;

  return (
    <EnlargedPhoto
      src={user.face}
      name={`${user.firstName} ${user.lastName}`}
    />
  );
}

/**
 * Sin baja no se dibuja (la pide la persona, no se ofrece). Pedida, el botón
 * la ejecuta; ejecutada, la revierte (RF-34).
 */
function ClosureSection({ user }: { user: AdminUser }) {
  if (!user.closureRequested && !user.closed) return null;

  return (
    <div className="flex flex-col gap-3 border-t border-border pt-3">
      <div className="flex flex-col gap-1">
        {user.closed ? (
          <p className="text-body-sm text-ink">
            Dada de baja
            {user.closedAt ? ` el ${dateWithTime(user.closedAt)}` : ""}
            {user.closedBy ? ` por ${user.closedBy}` : ""}, a pedido suyo
            {user.closureRequestedAt
              ? ` del ${shortDate(user.closureRequestedAt)}`
              : ""}
            .
          </p>
        ) : (
          <p className="text-body-sm text-ink">
            Pidió la baja de su cuenta
            {user.closureRequestedAt
              ? ` el ${dateWithTime(user.closureRequestedAt)}`
              : ""}
            .
          </p>
        )}

        {/* Un CHECK garantiza el motivo si hay baja (RF-34). */}
        <p className="text-body-sm text-ink-secondary">
          <span className="text-ink-secondary">Motivo: </span>
          {user.closureReason}
        </p>

        <p className="text-caption text-ink-secondary">
          {user.closed
            ? "No puede entrar, y eso es lo que ve al intentarlo. No se borró nada: revertirla la devuelve con todo lo suyo."
            : "Mientras tanto su cuenta es de solo lectura: puede entrar y mirar, no comprar. Puede retirar el pedido ella misma."}
        </p>
      </div>

      <AccountClosure id={user.id} name={user.firstName} closed={user.closed} />
    </div>
  );
}

const EVENT_LABELS: Record<StatusChange["event"], string> = {
  bloqueo: "Bloqueada",
  desbloqueo: "Desbloqueada",
  baja: "Dada de baja",
  reversion_de_baja: "Baja revertida",
};

/**
 * Quién y cuándo, como pide §13.5. Es lo único que queda de una baja
 * revertida, que borra el pedido y su motivo.
 */
function StatusHistory({ changes }: { changes: StatusChange[] }) {
  if (changes.length === 0) return null;

  return (
    <SectionCard id="historial-cuenta" title="Historial de la cuenta">
      <ul className="flex flex-col gap-3">
        {changes.map((m) => (
          <li key={m.date} className="flex flex-col gap-0.5">
            <p className="text-body-sm text-ink">
              {EVENT_LABELS[m.event]}
              {" el "}
              <time dateTime={m.date}>{dateWithTime(m.date)}</time>
              {/* `actor_user_id` es SET NULL: si se borró esa cuenta, no hay
                  autor. */}
              {m.author ? ` por ${m.author}` : ""}.
            </p>
            {m.reason ? (
              <p className="text-caption text-ink-secondary">
                <span className="text-ink-secondary">Motivo: </span>
                {m.reason}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

/** Las últimas cinco y un enlace al listado (RF-26). */
function UserOrders({ user }: { user: AdminUser }) {
  if (user.orders === 0) {
    return (
      <SectionCard id="sus-ordenes" title="Sus órdenes">
        <p className="text-body-sm text-ink-secondary">
          Todavía no compró nada por la tienda. Si le vendiste por WhatsApp,
          podés cargar esa venta como orden manual y asociársela.
        </p>
      </SectionCard>
    );
  }

  return (
    <SectionCard
      id="sus-ordenes"
      title={
        <>
          Sus órdenes{" "}
          <span className="text-caption text-ink-secondary">
            ({user.orders})
          </span>
        </>
      }
      actions={
        user.orders > user.recentOrders.length ? (
          <Button asChild variant="tertiary" size="sm" className="-mr-2">
            {/* Al listado, buscando por su email. */}
            <Link
              href={`/admin/ordenes?estado=todas&q=${encodeURIComponent(user.email)}`}
            >
              Ver todas
            </Link>
          </Button>
        ) : null
      }
    >
      <ul className="flex flex-col">
        {user.recentOrders.map((order) => (
          <li
            key={order.orderNumber}
            className="border-b border-border last:border-b-0"
          >
            <Link
              href={`/admin/ordenes/${order.orderNumber}`}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 transition-colors duration-150 hover:text-brand"
            >
              <span className="text-body-sm font-medium text-ink">
                #{order.orderNumber}
              </span>
              <OrderStatusBadge status={order.status} />
              <span className="text-caption text-ink-secondary tabular-nums">
                <time dateTime={order.createdAt}>
                  {shortDate(order.createdAt)}
                </time>{" "}
                · {order.units} {order.units === 1 ? "unidad" : "unidades"}
              </span>
              <span className="ml-auto text-body-sm font-medium text-ink tabular-nums">
                {formatMoney(order.total)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}
