"use client";

import { usePathname } from "next/navigation";

import { AdminTabs } from "@/components/admin/tabs";

/**
 * Navegación entre marcas, categorías, colores y medios de pago: solapas
 * subrayadas y sin número (DR §6.9). Son rutas, no pestañas de cliente.
 */
const SOLAPAS = [
  { href: "/admin/catalogo/marcas", label: "Marcas" },
  { href: "/admin/catalogo/categorias", label: "Categorías" },
  { href: "/admin/catalogo/colores", label: "Colores" },
  // Los medios de pago no son catálogo, pero comparten pantalla: una sección
  // propia en el menú para cuatro filas sería de más.
  { href: "/admin/catalogo/medios-de-pago", label: "Medios de pago" },
];

export function SolapasDeCatalogo() {
  const pathname = usePathname();

  return (
    <AdminTabs
      label="Secciones del catálogo"
      variant="subrayado"
      tabs={SOLAPAS.map((s) => ({ ...s, isActive: pathname === s.href }))}
    />
  );
}
