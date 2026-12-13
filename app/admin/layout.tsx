import { AdminSidebar } from "@/components/admin/sidebar";
import { VersionNotice } from "@/components/admin/version-notice";
import { AdminFrame } from "@/components/admin/theme";
import { OfflineNotice } from "@/components/ui/offline-notice";
import { Toaster } from "@/components/ui/sonner";
import { THEME_COOKIE, parseTheme } from "@/lib/admin-theme";
import { requireAdmin } from "@/lib/session";
import { buildVersion } from "@/lib/version";
import { faceFor } from "@/modules/users/avatar";
import { cookies } from "next/headers";

/**
 * Segunda capa de autorización (TECHNICAL-SPEC §13.7): el proxy solo mira la
 * cookie; acá se lee el rol del perfil contra la base. Un customer recibe 404,
 * no 403, para no confirmar que el panel existe. Las Server Actions vuelven a
 * verificar en cada mutación.
 */
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Cada página lo repite: acá solo no alcanza, porque Next renderiza
  // layout y página en paralelo.
  const [session, cookieStore] = await Promise.all([requireAdmin(), cookies()]);

  return (
    // En columna hasta `lg`: la barra del teléfono de `AdminSidebar` va
    // arriba del contenido, no como primera columna.
    <AdminFrame
      initialTheme={parseTheme(cookieStore.get(THEME_COOKIE)?.value)}
      className="flex min-h-svh flex-col bg-canvas text-ink lg:flex-row"
    >
      <AdminSidebar
        name={session.profile.fullName}
        avatar={faceFor(session.profile)}
      />
      <main className="min-w-0 flex-1 p-4 lg:p-6">{children}</main>

      {/* En el layout porque no se vuelve a montar al navegar: el aviso
          sobrevive al cambio de pantalla y el `aria-live` ya está en el DOM
          antes que su contenido. Adentro de `AdminFrame` porque `sonner`
          no usa portal y así hereda la escala y el modo. */}
      <Toaster />
      <OfflineNotice />

      {/* Avisa si hubo un despliegue con el panel abierto: desde ahí
          «Guardar» falla (`lib/version.ts`). */}
      <VersionNotice version={buildVersion()} />
    </AdminFrame>
  );
}
