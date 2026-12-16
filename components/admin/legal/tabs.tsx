"use client";

import { usePathname } from "next/navigation";

import { AdminTabs } from "@/components/admin/tabs";
import { LEGAL_PAGES } from "@/modules/content/legal-pages";

export const SELLER_HREF = "/admin/legales/quien-vende";

/** Subrayado y sin número (DR §6.9): cada solapa es otra página. */
export function LegalTabs() {
  const pathname = usePathname();

  return (
    <AdminTabs
      label="Páginas legales"
      variant="subrayado"
      tabs={[
        ...LEGAL_PAGES.map((p) => {
          const href = `/admin/legales/${p.slug}`;
          return { href, label: p.title, isActive: pathname === href };
        }),
        // En la computadora ancha el formulario está al costado del texto,
        // salvo que se haya abierto esta solapa.
        {
          href: SELLER_HREF,
          label: "Quién vende",
          isActive: pathname === SELLER_HREF,
          hiddenFromXl: pathname !== SELLER_HREF,
        },
      ]}
    />
  );
}
