import Link from "next/link";
import { Suspense } from "react";
// Sin esta hoja el blobatar sale quieto. Solo en la tienda: en el panel las
// caras no se mueven.
import "blobatar/motion.css";

import { AnimatedFace } from "@/components/shop/animated-face";
import { PausedAccountProvider } from "@/components/shop/paused-account";
import { PAUSE_NOTICE_ID } from "@/components/shop/paused-account-id";
import { ResumeFavorite } from "@/components/shop/favorite";
import { SiteFooter } from "@/components/shop/site-footer";
import { SiteHeader } from "@/components/shop/site-header";
import { WelcomeToast } from "@/components/shop/welcome-toast";
import { OfflineNotice } from "@/components/ui/offline-notice";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getSession } from "@/lib/session";
import { countUnits } from "@/modules/cart/queries";
import { todaysScene } from "@/lib/scenes";
import { isInMaintenance } from "@/modules/settings/maintenance";
import { readShopSettings } from "@/modules/settings/queries";
import { hasPendingFavorite } from "@/modules/users/favorites/pending";

export default async function ShopLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // No es control de acceso (eso lo hace cada página y cada acción): es el
  // saludo del encabezado.
  const session = await getSession();

  // Con la baja pedida la cuenta es de solo lectura hasta que se ejecute o se
  // retire.
  const paused = session?.profile.closureRequestedAt != null;

  // El interruptor de mantenimiento lee la misma memoria que el proxy: el
  // aviso y el bloqueo dicen siempre lo mismo.
  //
  // El favorito pendiente se mira acá y no en cada página porque quien ingresa
  // vuelve a la que estaba. Sin sesión, la nota sigue esperando.
  //
  // Si la base no contesta la configuración, el pie sale sin redes y la tienda
  // sin escena, en vez de tirarla entera.
  const [cartUnits, closedToOthers, pendingFavorite, shopSettings] =
    await Promise.all([
      session ? countUnits(session.profile.id) : 0,
      session?.role === "admin" ? isInMaintenance() : false,
      // Con la cuenta en pausa no se retoma nada: la acción la rechazaría.
      session && !paused ? hasPendingFavorite() : false,
      readShopSettings().catch(() => undefined),
    ]);

  const scene = shopSettings ? todaysScene(shopSettings.scenes) : null;

  return (
    // Radix exige un proveedor arriba de cualquier tooltip. Va acá y no en la
    // raíz para que Floating UI no viaje al ingreso ni al panel, que no tienen
    // tooltips; si el panel los suma, lleva su propio proveedor.
    <TooltipProvider>
      <div className="flex min-h-svh flex-col bg-canvas">
        {closedToOthers ? <ShopClosedNotice /> : null}
        {paused ? <ClosureRequestedNotice /> : null}
        {pendingFavorite ? <ResumeFavorite /> : null}

        {/* El buscador lee la URL, así que el encabezado necesita el límite
          de Suspense que Next exige alrededor de useSearchParams. */}
        <Suspense fallback={<div className="h-14 bg-surface" />}>
          <SiteHeader
            userName={session?.profile.fullName ?? null}
            userFace={
              session ? <AnimatedFace account={session.profile} /> : null
            }
            cartCount={cartUnits}
            scene={scene}
          />
        </Suspense>

        <main className="flex-1">
          <PausedAccountProvider paused={paused}>
            {children}
          </PausedAccountProvider>
        </main>

        <SiteFooter
          socialLinks={shopSettings?.socialLinks}
          dataFiscalUrl={shopSettings?.dataFiscalUrl}
        />

        <Toaster />
        <OfflineNotice />
        {session ? (
          <WelcomeToast firstName={session.profile.firstName} />
        ) : null}
      </div>
    </TooltipProvider>
  );
}

/**
 * En cada página: es a lo que señalan los botones apagados por la pausa. En
 * tinte de advertencia y no en tinta, que es el aviso de la administradora.
 */
function ClosureRequestedNotice() {
  return (
    <div
      role="status"
      className="bg-warning-tint px-4 py-2 text-center text-body-sm text-ink"
    >
      <span id={PAUSE_NOTICE_ID}>
        Pediste la baja de tu cuenta: podés mirar la tienda, pero no comprar ni
        hacer cambios.
      </span>{" "}
      <Link
        href="/mi-cuenta#baja"
        className="rounded-pill font-medium underline underline-offset-4"
      >
        Retirar el pedido
      </Link>
    </div>
  );
}

/**
 * Sin esto es fácil olvidarse de reabrirla: desde su sesión la tienda se ve
 * perfecta. En tinta y no en burdeos, que §2.1 reserva para la acción.
 */
function ShopClosedNotice() {
  return (
    <div
      role="status"
      className="bg-ink px-4 py-2 text-center text-body-sm text-ink-inverse"
    >
      La tienda está cerrada al público: solo vos la ves así.{" "}
      <Link
        href="/admin/configuracion"
        className="rounded-pill font-medium underline underline-offset-4"
      >
        Abrirla
      </Link>
    </div>
  );
}
