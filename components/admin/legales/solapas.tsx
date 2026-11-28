"use client";

import { usePathname } from "next/navigation";

import { AdminTabs } from "@/components/admin/tabs";
import { LEGAL_PAGES } from "@/modules/content/legal-pages";

/** Subrayado y sin número (DR §6.9): cada solapa es otra página. */
export function SolapasDeLegales() {
  const pathname = usePathname();

  return (
    <AdminTabs
      label="Páginas legales"
      variant="subrayado"
      tabs={LEGAL_PAGES.map((p) => {
        const href = `/admin/legales/${p.slug}`;
        return { href, label: p.title, isActive: pathname === href };
      })}
    />
  );
}
