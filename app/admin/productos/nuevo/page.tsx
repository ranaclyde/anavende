import type { Metadata } from "next";

import { AdminHeader } from "@/components/admin/header";
import { ProductForm } from "@/components/admin/products/form";
import { productOptions } from "@/modules/catalog/products/queries";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Nuevo producto" };

export default async function NewProductPage() {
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

      <ProductForm product={null} brands={brands} categories={categories} />
    </div>
  );
}
