import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { FavoriteButton } from "@/components/shop/favorite";
import { ViewToggleButton } from "@/components/shop/favorites/view-button";
import { FavoriteRow } from "@/components/shop/favorites/row";
import { Pagination } from "@/components/ui/pagination";
import { ProductCard } from "@/components/shop/product-card";
import { Button } from "@/components/ui/button";
import { getIdentity, getSession } from "@/lib/session";
import { PAGE_SIZE } from "@/modules/catalog/products/shop-filters";
import {
  readFavorites,
  type Favorite,
} from "@/modules/users/favorites/queries";
import { readView } from "@/modules/users/favorites/view";

export const metadata: Metadata = { title: "Favoritos" };

const PATH = "/mi-cuenta/favoritos";

/**
 * Quitar no saca el favorito en el acto: el corazón se vacía y el producto se
 * queda hasta la próxima visita, para poder volver a tocarlo si fue sin querer.
 */

type Props = {
  searchParams: Promise<{ pagina?: string | string[] }>;
};

function pageUrl(n: number): string {
  return n === 1 ? PATH : `${PATH}?pagina=${n}`;
}

/** Lo que no es un entero positivo vale 1: un `?pagina=x` no es un error. */
function readPage(value: string | string[] | undefined): number {
  const n = Number.parseInt(
    Array.isArray(value) ? (value[0] ?? "") : (value ?? ""),
    10,
  );
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

export default async function FavoritesPage({ searchParams }: Props) {
  const [session, query, view] = await Promise.all([
    getSession(),
    searchParams,
    readView(),
  ]);

  if (!session) {
    if (await getIdentity()) redirect("/completar-perfil");
    redirect(`/ingresar?volver=${PATH}`);
  }

  const page = readPage(query.pagina);
  const { favorites, total } = await readFavorites(session.profile.id, {
    page,
  });
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // Una página que ya no existe (se quitaron favoritos, o un enlace viejo)
  // lleva a la última que sí.
  if (page > pageCount) redirect(pageUrl(pageCount));

  const heartButton = (f: Favorite) => (
    <FavoriteButton
      shape="corazon"
      productId={f.id}
      name={f.name}
      marked
      signedIn
      returnTo={pageUrl(page)}
    />
  );

  return (
    <section aria-labelledby="titulo" className="flex flex-col gap-6">
      <header className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="titulo" className="text-heading text-ink">
            Favoritos
          </h2>
          {total > 0 ? (
            <p className="text-body text-ink-secondary">
              Tocá uno para elegir el color y agregarlo al carrito.
            </p>
          ) : null}
        </div>
        {total > 0 ? <ViewToggleButton view={view} /> : null}
      </header>

      {total === 0 ? (
        <NoFavorites />
      ) : view === "lista" ? (
        <ul className="flex flex-col gap-3">
          {favorites.map((f) => (
            <li key={f.id}>
              <FavoriteRow favorite={f} favoriteAction={heartButton(f)} />
            </li>
          ))}
        </ul>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {favorites.map((f, i) => (
            <li key={f.id}>
              <ProductCard
                product={f}
                unavailable={!f.isActive}
                eager={i < 3}
                favoriteAction={heartButton(f)}
              />
            </li>
          ))}
        </ul>
      )}

      <Pagination page={page} pageCount={pageCount} href={pageUrl} />
    </section>
  );
}

function NoFavorites() {
  return (
    <div className="flex flex-col items-center gap-3 rounded-card bg-surface px-6 py-16 text-center shadow-md">
      <h3 className="text-heading text-ink">Todavía no tenés favoritos</h3>
      <p className="max-w-prose text-body text-ink-secondary">
        Tocá el corazón de un producto para guardarlo acá.
      </p>
      <Button asChild variant="brand" size="lg" className="mt-2">
        <Link href="/productos">Explorar el catálogo</Link>
      </Button>
    </div>
  );
}
