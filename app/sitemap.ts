import type { MetadataRoute } from "next";

import { absoluteUrl } from "@/lib/seo";
import { categoryUrl } from "@/modules/catalog/products/shop-filters";
import {
  sitemapCategories,
  sitemapProducts,
} from "@/modules/catalog/products/sitemap";
import { LEGAL_PAGES } from "@/modules/content/legal-pages";

/**
 * Solo lo que se indexa: los filtros salen `noindex` (`isCatalogIndexable`) y
 * no entran. Sin `priority` ni `changeFrequency`, que Google ignora.
 */

// Sin esto `next build` lo prerrenderiza y consulta la base al compilar, donde
// no la hay (§18.2). En `next dev` no se ve.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [productos, categorias] = await Promise.all([
    sitemapProducts(),
    sitemapCategories(),
  ]);

  // Viene ordenada por `updated_at DESC`: el primero es el último cambio.
  const ultimoCambio = productos[0]?.updatedAt;

  return [
    { url: absoluteUrl("/"), lastModified: ultimoCambio },
    { url: absoluteUrl("/productos"), lastModified: ultimoCambio },
    { url: absoluteUrl("/categorias"), lastModified: ultimoCambio },
    ...categorias.map((c) => ({
      url: absoluteUrl(categoryUrl(c.slug)),
      lastModified: c.updatedAt,
    })),
    ...productos.map((p) => ({
      url: absoluteUrl(`/productos/${p.slug}`),
      lastModified: p.updatedAt,
    })),
    // Sin fecha: sería una consulta más para un dato que nadie usa.
    ...LEGAL_PAGES.map((p) => ({
      url: absoluteUrl(`/legales/${p.slug}`),
    })),
    { url: absoluteUrl("/contacto") },
    { url: absoluteUrl("/nosotros") },
  ];
}
