import { CAROUSEL_ITEM_WIDTH, Carousel } from "@/components/shop/carousel";
import { FavoriteButton } from "@/components/shop/favorite";
import {
  GrillaDeLaHome,
  SeccionDeLaHome,
} from "@/components/shop/home/seccion";
import { ProductCard, type CardProduct } from "@/components/shop/product-card";
import { Skeleton } from "@/components/ui/skeleton";
import { categoryUrl, shopUrl } from "@/modules/catalog/products/shop-filters";
import {
  readCompleteYourSetup,
  readRecommended,
  PER_BLOCK,
  type Complements,
} from "@/modules/catalog/products/recommended";
import { favoriteIds } from "@/modules/users/favorites/queries";

/**
 * Los bloques de recomendados de la ficha (RF-32). Quien los usa los envuelve
 * en `<Suspense>` con `EsqueletoDeRecomendados`, para no demorar la ficha.
 */
export async function RecommendedProducts({
  productId,
  returnPath,
  category,
  userId,
}: {
  productId: string;
  /** A dónde vuelve quien toca un corazón sin sesión. */
  returnPath: string;
  category: { slug: string; name: string };
  userId: string | null;
}) {
  const [{ complements, similar }, favorites] = await Promise.all([
    readRecommended(productId),
    userId ? favoriteIds(userId) : null,
  ]);

  if (complements.products.length === 0 && similar.length === 0) {
    return null;
  }

  const cards = (products: CardProduct[]) => (
    <ProductCards
      products={products}
      favorites={favorites}
      returnPath={returnPath}
    />
  );

  return (
    <Blocks>
      <ComplementsBlock
        title="También te puede interesar"
        complements={complements}
        favorites={favorites}
        returnPath={returnPath}
      />

      {similar.length > 0 ? (
        <SeccionDeLaHome
          titulo="Productos similares"
          enlace={{
            href: categoryUrl(category.slug),
            etiqueta: `Ver todo en ${category.name}`,
          }}
        >
          <GrillaDeLaHome>{cards(similar)}</GrillaDeLaHome>
        </SeccionDeLaHome>
      ) : null}
    </Blocks>
  );
}

/**
 * «Completá tu setup», del carrito. Va a lo ancho y no en la columna del
 * resumen: es `sticky`, y lo que va debajo se esconde detrás al desplazar.
 */
export async function CompleteYourSetup({
  variants,
  userId,
}: {
  /** Todas las del carrito, también las que ya no se venden. */
  variants: string[];
  userId: string;
}) {
  const [complements, favorites] = await Promise.all([
    readCompleteYourSetup(variants),
    favoriteIds(userId),
  ]);

  if (complements.products.length === 0) return null;

  return (
    <Blocks>
      <ComplementsBlock
        title="Completá tu setup"
        complements={complements}
        favorites={favorites}
        returnPath="/carrito"
      />
    </Blocks>
  );
}

/** «Mouses, Micrófonos y Teclados». */
function listNames(names: string[]): string {
  return names.length > 1
    ? `${names.slice(0, -1).join(", ")} y ${names.at(-1)}`
    : (names[0] ?? "");
}

/** Un bloque de complementos: hasta cuatro en grilla; con más, se desliza. */
function ComplementsBlock({
  title,
  complements: { products, categories },
  favorites,
  returnPath,
}: {
  title: string;
  complements: Complements;
  favorites: string[] | null;
  returnPath: string;
}) {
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
    <SeccionDeLaHome
      titulo={title}
      enlace={
        categories.length > 0
          ? {
              href:
                categories.length === 1
                  ? categoryUrl(categories[0].slug)
                  : shopUrl({ category: categories.map((c) => c.slug) }),
              etiqueta: `Ver todo en ${listNames(categories.map((c) => c.name))}`,
            }
          : undefined
      }
    >
      {inCarousel ? (
        <Carousel>{cards}</Carousel>
      ) : (
        <GrillaDeLaHome>{cards}</GrillaDeLaHome>
      )}
    </SeccionDeLaHome>
  );
}

/**
 * Las tarjetas de un bloque, con su corazón. `favoritos` es `null` sin
 * sesión, y entonces el corazón manda a ingresar y vuelve a `ruta`.
 */
export function ProductCards({
  products,
  favorites,
  returnPath,
  inCarousel = false,
}: {
  products: CardProduct[];
  favorites: string[] | null;
  returnPath: string;
  inCarousel?: boolean;
}) {
  const savedIds = new Set(favorites ?? []);

  return products.map((product) => (
    <li
      key={product.id}
      className={inCarousel ? CAROUSEL_ITEM_WIDTH : undefined}
    >
      <ProductCard
        product={product}
        favoriteAction={
          <FavoriteButton
            shape="corazon"
            productId={product.id}
            name={product.name}
            marked={savedIds.has(product.id)}
            signedIn={favorites !== null}
            returnTo={returnPath}
          />
        }
      />
    </li>
  ));
}

export function Blocks({ children }: { children: React.ReactNode }) {
  return <div className="mt-16 flex flex-col gap-16">{children}</div>;
}

/** Mientras llegan: la forma real, para no empujar el pie de página de golpe. */
export function RecommendedSkeleton({ blocks = 2 }: { blocks?: number }) {
  return (
    <Blocks>
      {Array.from({ length: blocks }, (_, block) => (
        <div key={block} className="flex flex-col gap-5">
          <Skeleton className="h-6 w-56 max-w-full" />
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: PER_BLOCK }, (_, i) => (
              <li
                key={i}
                className="flex flex-col gap-3 rounded-card bg-surface p-3 shadow-md"
              >
                <Skeleton className="aspect-square w-full rounded-image" />
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-5 w-24" />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </Blocks>
  );
}
