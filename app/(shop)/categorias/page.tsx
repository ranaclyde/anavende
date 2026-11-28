import type { Metadata } from "next";

import { CategoryList } from "@/components/shop/category-list";
import { OPEN_GRAPH_BASE } from "@/lib/seo";
import { readShopCategories } from "@/modules/catalog/products/shop-categories";
import { HOME_CATEGORIES } from "@/modules/catalog/products/home";
import { readWhatsappNumber } from "@/modules/settings/queries";

const DESCRIPTION =
  "Todas las categorías de AnaVende, de la A a la Z: teclados, mouses, auriculares, cables y más. Si no encontrás lo que buscás, escribinos.";

export const metadata: Metadata = {
  title: "Categorías",
  description: DESCRIPTION,
  // El `?q=` del buscador no hace otra página: el canónico es siempre la
  // lista entera.
  alternates: { canonical: "/categorias" },
  openGraph: {
    ...OPEN_GRAPH_BASE,
    url: "/categorias",
    title: "Categorías",
    description: DESCRIPTION,
  },
};

/**
 * La página trae todas y el buscador filtra en el navegador; el `?q=` se pasa
 * para que la primera pintura ya sea el resultado.
 */
export default async function CategoriesPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const [categories, whatsapp, { q }] = await Promise.all([
    readShopCategories(),
    readWhatsappNumber(),
    searchParams,
  ]);

  return (
    <div className="mx-auto w-full max-w-shop px-4 py-10 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-2 pb-7">
        <h1 className="text-title text-ink">Categorías</h1>
        <p className="text-body text-ink-secondary">
          Todo lo que vendemos, de la A a la Z.
        </p>
      </header>

      <CategoryList
        categories={categories}
        featuredLimit={HOME_CATEGORIES}
        whatsapp={whatsapp}
        initialQuery={typeof q === "string" ? q : ""}
      />
    </div>
  );
}
