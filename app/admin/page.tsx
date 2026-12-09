import {
  ArrowRight,
  Banknote,
  Package,
  PackageCheck,
  Plus,
  ShoppingBag,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ShopStatus } from "@/components/admin/settings/maintenance";
import { WatermarkStatus } from "@/components/admin/settings/watermark";
import { SalesChart } from "@/components/admin/reports/charts";
import { SectionCard } from "@/components/admin/card";
import { AdminHeader } from "@/components/admin/header";
import { Button } from "@/components/ui/button";
import { currentMonth } from "@/lib/dates";
import { formatMoney, isZero } from "@/lib/money";
import { isWatermarkEnabled } from "@/modules/watermark/queries";
import { readMonthSummary, readTodoCounts } from "@/modules/dashboard/queries";
import { wholeMonth, todayInZone } from "@/modules/reports/period";
import { salesOverTime, type SalesPoint } from "@/modules/reports/queries";
import {
  readMaintenanceMode,
  readLowStockThreshold,
} from "@/modules/settings/queries";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Panel" };

type TodoCounts = Awaited<ReturnType<typeof readTodoCounts>>;

/**
 * Inicio del panel (RF-14, DR §6.9). Cada número enlaza al listado que lo
 * produjo con la misma fecha de corte (`modules/dashboard/queries.ts`), así el
 * tablero y el listado no pueden decir cosas distintas.
 */
export default async function DashboardPage() {
  const { profile } = await requireAdmin();

  // Todo adentro del `Promise.all`: una promesa que arranca afuera y espera
  // detrás de otro `await` queda sin manejar si ese otro falla primero (pasa
  // en el build, que pinta esta página sin base). El modo mantenimiento se lee
  // de la base, no de la memoria del proxy, para mostrar lo recién guardado.
  const today = todayInZone();
  const [todoCounts, month, maintenance, byDay, watermark] = await Promise.all([
    readLowStockThreshold().then(readTodoCounts),
    readMonthSummary(),
    readMaintenanceMode(),
    salesOverTime(wholeMonth(today), "dia"),
    isWatermarkEnabled(),
  ]);

  return (
    <div className="flex w-full flex-col gap-6">
      <AdminHeader
        title={greeting(profile.firstName)}
        subtitle="¿Qué hacemos hoy?"
      />

      <Summary data={month} activeOrders={todoCounts.activeOrders} />

      {/* Tres columnas desde `xl`, el corte de las fichas de dos columnas: por
          debajo, el menú se come el ancho. */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3 xl:items-start">
        <TodoList data={todoCounts} />
        <Shortcuts />
        <SectionCard id="tu-tienda" title="Tu tienda">
          <ul className="flex flex-col divide-y divide-border">
            <li className="pb-3">
              <ShopStatus isActive={maintenance} />
            </li>
            <li className="pt-3">
              <WatermarkStatus isActive={watermark} />
            </li>
          </ul>
        </SectionCard>
      </div>

      <SalesByDay byDay={byDay} today={today} />
    </div>
  );
}

/** El nombre es obligatorio en la base, pero puede llegar vacío. */
function greeting(firstName: string) {
  const name = firstName.trim();
  return name ? `Hola, ${name}` : "Hola";
}

/**
 * Las cifras de arriba. Solo las del mes nombran el mes: el 1° caen a cero, y
 * sin decir cuál se cuenta parece que algo se rompió. Las activas son de hoy.
 */
function Summary({
  data,
  activeOrders,
}: {
  data: Awaited<ReturnType<typeof readMonthSummary>>;
  activeOrders: number;
}) {
  const month = currentMonth();
  const finalized = `/admin/ordenes?estado=finalizadas&desde=${data.from}`;

  // Una lista y no un `<dl>`: un `<a>` no puede colgar de un `<dl>`.
  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Stat
        title={`Vendido en ${month}`}
        value={formatMoney(data.sold)}
        href={finalized}
        icon={Banknote}
      />
      <Stat
        title={`${data.orders === 1 ? "Orden finalizada" : "Órdenes finalizadas"} en ${month}`}
        value={String(data.orders)}
        href={finalized}
        icon={PackageCheck}
      />
      <Stat
        title={activeOrders === 1 ? "Orden activa" : "Órdenes activas"}
        value={String(activeOrders)}
        // Sin parámetros: el listado ya abre en «Activas».
        href="/admin/ordenes"
        icon={ShoppingBag}
      />
      <Stat
        title="Productos activos"
        value={String(data.activeProducts)}
        href="/admin/productos?estado=activos"
        icon={Package}
      />
    </ul>
  );
}

/**
 * El enlace envuelve todo el bloque: un blanco más grande en el teléfono. Al
 * pasar el puntero, o con el foco, sube el ícono de la sección desde la
 * esquina, para que se note que se puede abrir. Sin sombra: el panel separa
 * por borde (DESIGN.md, «sombra o borde»).
 */
function Stat({
  title,
  value,
  href,
  icon: Icon,
}: {
  title: string;
  value: string;
  href: string;
  /** Lo que cuenta la cifra; decorativo, el nombre lo da `title`. */
  icon: LucideIcon;
}) {
  return (
    <li>
      <Link
        href={href}
        className="group relative flex h-full flex-col gap-1.5 overflow-hidden rounded-panel-card border border-border bg-surface p-5 transition-[border-color,translate] duration-200 hover:border-border-strong focus-visible:border-border-strong motion-safe:hover:-translate-y-0.5"
      >
        <span className="relative z-10 text-display text-ink tabular-nums">
          {value}
        </span>
        <span className="relative z-10 text-body-sm text-ink-secondary">
          {title}
        </span>
        <span
          aria-hidden
          className="pointer-events-none absolute -right-8 -bottom-8 size-28 opacity-0 transition-[opacity,translate] duration-700 ease-out group-hover:opacity-100 group-focus-visible:opacity-100 motion-safe:translate-x-full motion-safe:translate-y-full motion-safe:group-hover:translate-0 motion-safe:group-focus-visible:translate-0"
        >
          <span className="flex size-full -rotate-12 items-start justify-start rounded-[1.75rem] bg-canvas pt-5 pl-5 text-ink-tertiary">
            <Icon className="size-9 rotate-12" />
          </span>
        </span>
      </Link>
    </li>
  );
}

/** Ordenado por urgencia, no por el menú: órdenes, stock y bajas pedidas. */
function TodoList({ data }: { data: TodoCounts }) {
  const { activeOrders, toRestock, outOfStock, closureRequests } = data;
  const hasAny = activeOrders + toRestock + closureRequests > 0;
  // Si todos los que hay que reponer están en cero, se dice una sola vez.
  const allOut = outOfStock === toRestock;

  return (
    <SectionCard id="para-hacer" title="Para hacer">
      {hasAny ? (
        <ul className="flex flex-col divide-y divide-border">
          <TodoItem
            count={activeOrders}
            href="/admin/ordenes"
            action="Ver las órdenes"
          >
            {activeOrders === 1
              ? "orden activa esperando que la prepares"
              : "órdenes activas esperando que las prepares"}
          </TodoItem>

          <TodoItem
            count={toRestock}
            href="/admin/productos?estado=activos&stock=reponer"
            action="Ver los productos"
            danger={allOut}
          >
            {/* Sin stock se nombra aparte (RF-20). */}
            {allOut ? (
              <span className="text-danger">
                {toRestock === 1 ? "producto sin stock" : "productos sin stock"}
              </span>
            ) : (
              <>
                {toRestock === 1
                  ? "producto para reponer"
                  : "productos para reponer"}
                {outOfStock > 0 ? (
                  <span className="font-medium text-danger">
                    , {outOfStock} sin stock
                  </span>
                ) : null}
              </>
            )}
          </TodoItem>

          <TodoItem
            count={closureRequests}
            href="/admin/usuarios?estado=baja-pedida"
            action="Ver en Usuarios"
          >
            {closureRequests === 1
              ? "comprador pidió la baja de su cuenta"
              : "compradores pidieron la baja de su cuenta"}
          </TodoItem>
        </ul>
      ) : (
        <p className="text-body-sm text-ink-secondary">
          No hay nada esperando: ninguna orden por preparar, nada para reponer y
          ninguna baja pedida.
        </p>
      )}
    </SectionCard>
  );
}

/**
 * Un renglón, y sólo si hay algo que contar: un cero no es un pendiente. El
 * número va grande y adelante, para leer la cantidad de un vistazo.
 */
function TodoItem({
  count,
  href,
  action,
  danger = false,
  children,
}: {
  count: number;
  href: string;
  /** Qué se abre. Se lee entero con lectores de pantalla, y a la vista es «Ver». */
  action: string;
  danger?: boolean;
  children: React.ReactNode;
}) {
  if (count === 0) return null;

  // Sin `flex-wrap`: envuelve el texto y el «Ver» se queda al lado, para que
  // la lista no quede dispareja en el teléfono.
  return (
    <li className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
      <p className="flex min-w-0 flex-1 items-center gap-3 text-body-sm text-ink">
        <span
          className={`min-w-8 text-title tabular-nums ${danger ? "text-danger" : "text-ink"}`}
        >
          {count}
        </span>
        <span className="min-w-0">{children}</span>
      </p>
      <Button asChild variant="tertiary" size="sm" className="-mr-2 shrink-0">
        <Link href={href}>
          <span className="sr-only">{action}</span>
          <span aria-hidden>Ver</span>
          <ArrowRight aria-hidden />
        </Link>
      </Button>
    </li>
  );
}

const SHORTCUTS = [
  {
    href: "/admin/productos/nuevo",
    label: "Nuevo producto",
    hint: "Datos, fotos y colores",
  },
  {
    href: "/admin/ordenes/nueva",
    label: "Nueva orden",
    hint: "Una venta por WhatsApp, por teléfono o en persona",
  },
  {
    href: "/admin/usuarios/nuevo",
    label: "Nueva cuenta",
    hint: "Para un comprador o una administradora",
  },
] as const;

function Shortcuts() {
  return (
    <SectionCard id="crear" title="Crear">
      <ul className="-mx-2 flex flex-col">
        {SHORTCUTS.map(({ href, label, hint }) => (
          <li key={href}>
            <Link
              href={href}
              className="flex min-h-11 items-center gap-3 rounded-panel-control px-2 py-1.5 transition-colors duration-150 hover:bg-surface-sunken"
            >
              <span
                aria-hidden
                className="flex size-8 shrink-0 items-center justify-center rounded-panel-control bg-brand-tint text-brand"
              >
                <Plus className="size-4" />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="text-body-sm font-medium text-ink">
                  {label}
                </span>
                <span className="text-caption text-ink-secondary">{hint}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

/**
 * Lo vendido cada día del mes. Queda en su fila hasta que el issue #260 lo
 * amplíe con las visitas.
 */
function SalesByDay({ byDay, today }: { byDay: SalesPoint[]; today: string }) {
  // Sin una sola venta, treinta columnas en cero no dicen nada que esta
  // frase no diga mejor.
  const hadSales = byDay.some((p) => !isZero(p.sold));

  return (
    <SectionCard
      id="vendido-por-dia"
      actions={
        <Button asChild variant="tertiary" size="sm" className="-mr-2">
          <Link href="/admin/reportes">
            Ver reportes
            <ArrowRight aria-hidden />
          </Link>
        </Button>
      }
      title={
        <>
          Vendido por día{" "}
          <span className="text-body-sm font-normal text-ink-secondary">
            ({currentMonth()})
          </span>
        </>
      }
    >
      {hadSales ? (
        <SalesChart
          points={byDay}
          grouping="dia"
          to={today}
          label={`Lo vendido cada día de ${currentMonth()}`}
          className="aspect-auto h-48 w-full"
        />
      ) : (
        <p className="text-body-sm text-ink-secondary">
          Todavía no hubo ventas este mes: el gráfico aparece con la primera
          orden finalizada.
        </p>
      )}
    </SectionCard>
  );
}
