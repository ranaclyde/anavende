import type { Metadata } from "next";

import { AdminHeader } from "@/components/admin/header";
import { FormularioDeProducto } from "@/components/admin/productos/formulario";
import { productOptions } from "@/modules/catalog/products/queries";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Nuevo producto" };

export default async function NuevoProducto() {
  await requireAdmin();

  const { brands, categories } = await productOptions();

  // Sin marcas ni categorías se pinta igual: cada selector ofrece crear la
  // que falta.
  return (
    <div className="flex w-full max-w-admin-form flex-col gap-4">
      <AdminHeader
        title="Nuevo producto"
        subtitle="Cargás primero los datos básicos y después el stock."
        back={{ href: "/admin/productos", label: "Productos" }}
      />

      <FormularioDeProducto
        producto={null}
        marcas={brands}
        categorias={categories}
      />
    </div>
  );
}
