import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { BotonFavorito } from "@/components/shop/favorito";
import { BotonDeVista } from "@/components/shop/favoritos/boton-de-vista";
import { RenglonDeFavorito } from "@/components/shop/favoritos/renglon";
import { Pagination } from "@/components/ui/pagination";
import { TarjetaProducto } from "@/components/shop/tarjeta-producto";
import { Button } from "@/components/ui/button";
import { getIdentity, getSession } from "@/lib/session";
import { PAGE_SIZE } from "@/modules/catalog/products/shop-filters";
import {
  readFavorites,
  type Favorite,
} from "@/modules/users/favorites/queries";
import { readView } from "@/modules/users/favorites/view";

export const metadata: Metadata = { title: "Favoritos" };

const RUTA = "/mi-cuenta/favoritos";

/**
 * Quitar no saca el favorito en el acto: el corazón se vacía y el producto se
 * queda hasta la próxima visita, para poder volver a tocarlo si fue sin querer.
 */

type Props = {
  searchParams: Promise<{ pagina?: string | string[] }>;
};

function urlDePagina(n: number): string {
  return n === 1 ? RUTA : `${RUTA}?pagina=${n}`;
}

/** Lo que no es un entero positivo vale 1: un `?pagina=x` no es un error. */
function leerPagina(valor: string | string[] | undefined): number {
  const n = Number.parseInt(
    Array.isArray(valor) ? (valor[0] ?? "") : (valor ?? ""),
    10,
  );
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

export default async function Favoritos({ searchParams }: Props) {
  const [sesion, consulta, vista] = await Promise.all([
    getSession(),
    searchParams,
    readView(),
  ]);

  if (!sesion) {
    if (await getIdentity()) redirect("/completar-perfil");
    redirect(`/ingresar?volver=${RUTA}`);
  }

  const pagina = leerPagina(consulta.pagina);
  const { favorites, total } = await readFavorites(sesion.profile.id, {
    page: pagina,
  });
  const paginas = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // Una página que ya no existe (se quitaron favoritos, o un enlace viejo)
  // lleva a la última que sí.
  if (pagina > paginas) redirect(urlDePagina(paginas));

  const corazon = (f: Favorite) => (
    <BotonFavorito
      forma="corazon"
      productId={f.id}
      nombre={f.nombre}
      marcado
      conSesion
      volver={urlDePagina(pagina)}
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
        {total > 0 ? <BotonDeVista vista={vista} /> : null}
      </header>

      {total === 0 ? (
        <SinFavoritos />
      ) : vista === "lista" ? (
        <ul className="flex flex-col gap-3">
          {favorites.map((f) => (
            <li key={f.id}>
              <RenglonDeFavorito favorito={f} accionFavorito={corazon(f)} />
            </li>
          ))}
        </ul>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {favorites.map((f, i) => (
            <li key={f.id}>
              <TarjetaProducto
                producto={f}
                noDisponible={!f.isActive}
                inmediata={i < 3}
                accionFavorito={corazon(f)}
              />
            </li>
          ))}
        </ul>
      )}

      <Pagination page={pagina} pageCount={paginas} href={urlDePagina} />
    </section>
  );
}

function SinFavoritos() {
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
