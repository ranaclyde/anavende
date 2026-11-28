"use client";

import { usePathname } from "next/navigation";

import { SolapasDelPanel } from "@/components/admin/solapas";
import { LEGAL_PAGES } from "@/modules/content/legal-pages";

/** Subrayado y sin número (DR §6.9): cada solapa es otra página. */
export function SolapasDeLegales() {
  const pathname = usePathname();

  return (
    <SolapasDelPanel
      etiqueta="Páginas legales"
      variante="subrayado"
      solapas={LEGAL_PAGES.map((p) => {
        const href = `/admin/legales/${p.slug}`;
        return { href, etiqueta: p.title, activa: pathname === href };
      })}
    />
  );
}
