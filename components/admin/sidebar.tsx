"use client";

import {
  ArrowLeftRight,
  ChevronsLeft,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PanelsTopLeft,
  Scale,
  Settings,
  ShoppingBag,
  Store,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";

import { ThemeToggle } from "@/components/admin/theme";
import { LogoMark, HorizontalLogo } from "@/components/shop/logo";
import { Avatar } from "@/components/ui/avatar";
import { createPreference } from "@/lib/local-preference";
import { cn } from "@/lib/utils";
import { signOut } from "@/modules/users/actions";

/** Menú lateral del panel — DR §5.2. */

type Section = {
  href: string;
  label: string;
  Icon: typeof LayoutDashboard;
  exact?: boolean;
  /** Si está, la sección todavía no existe: se ve apagada y se dice por qué. */
  disabledReason?: string;
};

const SECTIONS: Section[] = [
  { href: "/admin", label: "Inicio", Icon: LayoutDashboard, exact: true },
  { href: "/admin/productos", label: "Productos", Icon: Package },
  { href: "/admin/ordenes", label: "Órdenes", Icon: ShoppingBag },
  {
    href: "/admin/devoluciones",
    label: "Devoluciones",
    Icon: ArrowLeftRight,
  },
  { href: "/admin/catalogo", label: "Catálogo", Icon: PanelsTopLeft },
  { href: "/admin/usuarios", label: "Usuarios", Icon: Users },
  { href: "/admin/reportes", label: "Reportes", Icon: FileText },
  { href: "/admin/legales", label: "Legales", Icon: Scale },
  { href: "/admin/configuracion", label: "Configuración", Icon: Settings },
];

const collapsePreference = createPreference("anavende:admin-menu");

export function AdminSidebar({
  name,
  avatar,
}: {
  name: string;
  /** La foto o el blobatar, ya resuelto en el servidor. */
  avatar: string;
}) {
  const pathname = usePathname();
  const collapsed = useSyncExternalStore(
    collapsePreference.subscribe,
    () => {
      const saved = collapsePreference.read();
      return saved !== null
        ? saved === "1"
        : window.matchMedia("(max-width: 1279px)").matches;
    },
    () => false,
  );
  const [openOnMobile, setOpenOnMobile] = useState(false);
  const [leaving, startSignOut] = useTransition();

  // Al navegar se cierra el panel de móvil. Se ajusta durante el render y no
  // en un efecto, para no pintar un cuadro con el panel abierto sobre la
  // página nueva.
  const [viewedPath, setViewedPath] = useState(pathname);
  if (viewedPath !== pathname) {
    setViewedPath(pathname);
    setOpenOnMobile(false);
  }

  // El foco entra al abrirlo y vuelve a «Abrir el menú» al cerrarlo, como en
  // un diálogo.
  const openButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  // El foco vuelve después de cerrar, en un efecto: con el menú abierto la
  // barra de arriba es inerte y un `focus()` en el mismo momento no entra. Al
  // cambiar de página no vuelve: el foco es de la página nueva.
  const restoreFocus = useRef(false);
  const closeMenu = () => {
    restoreFocus.current = true;
    setOpenOnMobile(false);
  };
  useEffect(() => {
    if (openOnMobile || !restoreFocus.current) return;
    restoreFocus.current = false;
    openButton.current?.focus();
  }, [openOnMobile]);

  useEffect(() => {
    if (!openOnMobile) return;
    closeButton.current?.focus();
    // Lo de atrás queda inerte, como con la capa de un diálogo: si no, Tab y
    // el lector de pantalla siguen en la página tapada.
    const page = document.querySelector("main");
    page?.setAttribute("inert", "");
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      restoreFocus.current = true;
      setOpenOnMobile(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      page?.removeAttribute("inert");
    };
  }, [openOnMobile]);

  // La barra de arriba dice la sección: en el teléfono el menú está escondido.
  const currentSection =
    SECTIONS.find(({ href, exact }) =>
      exact
        ? pathname === href
        : pathname === href || pathname.startsWith(`${href}/`),
    )?.label ?? "Panel";

  const toggleCollapse = () => {
    collapsePreference.write(collapsed ? "0" : "1");
  };

  return (
    <>
      {/* Barra de móvil: el menú se abre desde acá. */}
      <div
        inert={openOnMobile}
        className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-surface px-4 lg:hidden"
      >
        <button
          ref={openButton}
          type="button"
          aria-expanded={openOnMobile}
          aria-controls="menu-del-panel"
          onClick={() => setOpenOnMobile(true)}
          className="grid size-11 place-items-center rounded-panel-control text-ink-secondary transition-colors duration-150 hover:bg-surface-sunken hover:text-ink"
        >
          <Menu aria-hidden className="size-5" />
          <span className="sr-only">Abrir el menú</span>
        </button>
        <span className="text-body-sm font-medium text-ink">
          {currentSection}
        </span>
      </div>

      {openOnMobile && (
        // Fuera del orden de Tab y de la lectura: el menú ya tiene su «Cerrar
        // el menú».
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          onClick={closeMenu}
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
        />
      )}

      <aside
        id="menu-del-panel"
        aria-label="Secciones del panel"
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex flex-col border-r border-border bg-surface",
          "transition-[width,transform] duration-200 ease-[cubic-bezier(0.4,0,0.2,1)]",
          collapsed ? "w-16" : "w-60",
          // Móvil: cerrado, además de correrse queda invisible, o sus enlaces
          // siguen tomando el foco fuera de la pantalla.
          openOnMobile
            ? "w-60 translate-x-0"
            : // La visibilidad solo se anima al cerrar: en el primer cuadro de
              // una transición todavía está oculto, y ahí el foco no entra.
              "-translate-x-full max-lg:invisible max-lg:transition-[width,transform,visibility]",
          "lg:translate-x-0",
        )}
      >
        <div
          className={cn(
            "flex h-14 shrink-0 items-center gap-2.5 px-3",
            collapsed && !openOnMobile && "justify-center px-0",
          )}
        >
          <Link
            href="/admin"
            className="inline-flex h-8 max-md:h-11 items-center gap-2.5 rounded-panel-control"
            aria-label="AnaVende, inicio del panel"
          >
            {!collapsed || openOnMobile ? <HorizontalLogo /> : <LogoMark />}
          </Link>

          <button
            ref={closeButton}
            type="button"
            onClick={closeMenu}
            className="ml-auto grid size-9 max-md:size-11 place-items-center rounded-panel-control text-ink-secondary transition-colors duration-150 hover:bg-surface-sunken hover:text-ink lg:hidden"
          >
            <X aria-hidden className="size-5" />
            <span className="sr-only">Cerrar el menú</span>
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-2">
          <ul className="flex flex-col gap-0.5">
            {SECTIONS.map(({ href, label, Icon, exact, disabledReason }) => {
              const isActive = exact
                ? pathname === href
                : pathname === href || pathname.startsWith(`${href}/`);
              const iconOnly = collapsed && !openOnMobile;

              // Sin pantalla a la que ir: un `<span>` apagado, con el motivo
              // en el `title` y `aria-disabled` (DR §8).
              if (disabledReason) {
                return (
                  <li key={href}>
                    <span
                      aria-disabled
                      title={
                        iconOnly
                          ? `${label} — ${disabledReason}`
                          : disabledReason
                      }
                      className={cn(
                        "flex h-10 max-md:h-11 items-center gap-3 rounded-panel-control px-2.5",
                        "text-body-sm text-ink-tertiary",
                        iconOnly && "justify-center px-0",
                      )}
                    >
                      <Icon aria-hidden className="size-4 shrink-0" />
                      {!iconOnly && <span className="truncate">{label}</span>}
                    </span>
                  </li>
                );
              }

              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={isActive ? "page" : undefined}
                    title={iconOnly ? label : undefined}
                    className={cn(
                      "flex h-10 max-md:h-11 items-center gap-3 rounded-panel-control px-2.5",
                      "text-body-sm transition-colors duration-150",
                      iconOnly && "justify-center px-0",
                      isActive
                        ? // Fondo y color: no solo color (§9).
                          "bg-brand-tint font-medium text-brand"
                        : "text-ink-secondary hover:bg-surface-sunken hover:text-ink",
                    )}
                  >
                    <Icon aria-hidden className="size-4 shrink-0" />
                    {!iconOnly && <span className="truncate">{label}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex flex-col gap-1 border-t border-border p-2">
          <ThemeToggle iconOnly={collapsed && !openOnMobile} />

          <Link
            href="/"
            className={cn(
              "flex h-9 max-md:h-11 items-center gap-2 rounded-panel-control px-2.5",
              "text-body-sm text-ink-secondary transition-colors duration-150",
              "hover:bg-surface-sunken hover:text-ink",
              collapsed && !openOnMobile && "justify-center px-0",
            )}
            title={collapsed && !openOnMobile ? "Ver la tienda" : undefined}
          >
            <Store aria-hidden className="size-4 shrink-0" />
            {(!collapsed || openOnMobile) && (
              <span className="truncate">Ver la tienda</span>
            )}
          </Link>

          <button
            type="button"
            onClick={toggleCollapse}
            aria-expanded={!collapsed}
            className={cn(
              "hidden h-9 items-center gap-2 rounded-panel-control px-2.5 lg:flex",
              "text-body-sm text-ink-secondary transition-colors duration-150",
              "hover:bg-surface-sunken hover:text-ink",
              collapsed && "justify-center px-0",
            )}
          >
            <ChevronsLeft
              aria-hidden
              className={cn(
                "size-4 shrink-0 transition-transform duration-200",
                collapsed && "rotate-180",
              )}
            />
            {/* Una sola etiqueta a la vez, o el lector la lee dos veces. */}
            {collapsed ? (
              <span className="sr-only">Expandir el menú</span>
            ) : (
              <span className="truncate">Contraer el menú</span>
            )}
          </button>
        </div>

        {/* Quién está adentro (DR §5.2). */}
        <div
          className={cn(
            "flex items-center gap-2.5 border-t border-border px-3 py-3",
            collapsed && !openOnMobile && "flex-col gap-2 px-0",
          )}
        >
          {/* La misma cara que en la tienda. */}
          <Avatar src={avatar} size={32} />
          {(!collapsed || openOnMobile) && (
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-body-sm font-medium text-ink">
                {name}
              </span>
              {/* Todo el que entra es administrador: `requireAdmin`. */}
              <span className="truncate text-caption text-ink-secondary">
                Administradora
              </span>
            </span>
          )}

          {/* Apagado mientras sale, para que un segundo toque no mande otra. */}
          <button
            type="button"
            onClick={() => startSignOut(() => signOut())}
            disabled={leaving}
            aria-busy={leaving || undefined}
            title="Cerrar sesión"
            className="grid size-9 max-md:size-11 shrink-0 place-items-center rounded-panel-control text-ink-secondary transition-colors duration-150 hover:bg-surface-sunken hover:text-ink disabled:opacity-60"
          >
            <LogOut aria-hidden className="size-4" />
            <span className="sr-only">
              {leaving ? "Cerrando sesión" : "Cerrar sesión"}
            </span>
          </button>
        </div>
      </aside>

      {/* Reserva el ancho del menú fijo en escritorio. */}
      <div
        aria-hidden
        className={cn(
          "hidden shrink-0 transition-[width] duration-200 lg:block",
          collapsed ? "w-16" : "w-60",
        )}
      />
    </>
  );
}
