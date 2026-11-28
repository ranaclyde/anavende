import { Carousel } from "@/components/shop/carousel";
import {
  GrillaDeLaHome,
  SeccionDeLaHome,
} from "@/components/shop/home/seccion";
import { ProductCards } from "@/components/shop/recommended";
import { ClearRecentlyViewedButton } from "@/components/shop/recently-viewed-client";
import { getIdentity } from "@/lib/session";
import { PER_BLOCK } from "@/modules/catalog/products/recommended";
import { readRecentlyViewed } from "@/modules/catalog/products/recently-viewed";
import { favoriteIds } from "@/modules/users/favorites/queries";

/**
 * «Vistos recientemente» (RF-33). Va en `<Suspense>` sin esqueleto: la
 * mayoría de las visitas no tiene historial, y el esqueleto aparecería para
 * desaparecer.
 */
export async function RecentlyViewed({
  exclude = null,
  returnPath,
  className,
}: {
  /** En la ficha, el producto que se está viendo. */
  exclude?: string | null;
  /** A dónde vuelve quien toca un corazón sin sesión. */
  returnPath: string;
  /** El aire de arriba, que va solo si hay bloque. */
  className?: string;
}) {
  const [products, favorites] = await Promise.all([
    readRecentlyViewed(exclude),
    getIdentity().then((i) => (i ? favoriteIds(i.userId) : null)),
  ]);

  if (products.length === 0) return null;

  const inCarousel = products.length > PER_BLOCK;
  const cards = (
    <ProductCards
      products={products}
      favorites={favorites}
      returnPath={returnPath}
      inCarousel={inCarousel}
    />
  );

  return (
    <div className={className}>
      <SeccionDeLaHome
        titulo="Vistos recientemente"
        accion={<ClearRecentlyViewedButton />}
      >
        {inCarousel ? (
          <Carousel>{cards}</Carousel>
        ) : (
          <GrillaDeLaHome>{cards}</GrillaDeLaHome>
        )}
      </SeccionDeLaHome>
    </div>
  );
}
