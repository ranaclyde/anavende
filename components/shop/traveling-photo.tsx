"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { CSSProperties, MouseEvent, ReactNode } from "react";

/**
 * La foto que viaja de la tarjeta a la ficha, con View Transitions del
 * navegador. Sin soporte o con `prefers-reduced-motion`, navega como siempre.
 *
 * La arranca el enlace y no el `<ViewTransition>` de React: React solo anima
 * lo que está dentro de la pantalla, y la galería de la ficha nueva queda
 * fuera de la vista hasta que Next sube el scroll.
 *
 * Aterriza en el esqueleto (`loading.tsx`) o en la galería, lo que llegue
 * primero. El nombre se pone solo a la tarjeta tocada: en la home un producto
 * puede estar dos veces, y dos nombres iguales cortan la transición.
 */

/** El prefijo evita que un slug que empiece con un número sea un nombre inválido. */
function photoTransitionName(slug: string): string {
  return `foto-${slug}`;
}

/**
 * Tope de espera del lugar de llegada: mientras tanto la pantalla queda
 * congelada, así que es corto. Si el servidor tarda más, sigue sin animar.
 */
const MAX_WAIT_MS = 400;

/** La última foto tocada; vive en el módulo porque es de esta pestaña. */
let lastTapped: { slug: string; src: string } | null = null;

/**
 * Los atributos del lugar donde aterriza la foto de `slug`, o nada si no se
 * llegó tocando su tarjeta. En el servidor `lastTapped` está vacía: no rompe la
 * hidratación.
 */
export function photoArrival(slug: string): {
  style?: CSSProperties;
  "data-foto-llega"?: string;
} {
  if (lastTapped?.slug !== slug) return {};
  return {
    // `viewTransitionClass` todavía no está en los tipos de React.
    style: {
      viewTransitionName: photoTransitionName(slug),
      viewTransitionClass: "foto",
    } as CSSProperties,
    "data-foto-llega": slug,
  };
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** El enlace estirado de la tarjeta, su único pedazo de cliente. */
export function CardLink({
  href,
  slug,
  className,
  children,
}: {
  href: string;
  slug: string;
  className?: string;
  children: ReactNode;
}) {
  const router = useRouter();

  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
      return;
    if (!document.startViewTransition || prefersReducedMotion()) return;

    const photo = e.currentTarget
      .closest("article")
      ?.querySelector<HTMLImageElement>("img[data-foto-tarjeta]");
    if (!photo?.currentSrc) return;

    // `Link` no navega si el clic ya está atendido.
    e.preventDefault();
    lastTapped = { slug, src: photo.currentSrc };
    photo.style.setProperty("view-transition-name", photoTransitionName(slug));
    photo.style.setProperty("view-transition-class", "foto");

    const transition = document.startViewTransition(
      () =>
        new Promise<void>((resolve) => {
          router.push(href);
          const deadline = performance.now() + MAX_WAIT_MS;
          // `setTimeout` y no `requestAnimationFrame`: durante la espera el
          // navegador no dibuja, y los cuadros no corren.
          const poll = () => {
            const arrived = document.querySelector(
              `[data-foto-llega="${CSS.escape(slug)}"]`,
            );
            if (arrived || performance.now() > deadline) resolve();
            else window.setTimeout(poll, 16);
          };
          poll();
        }),
    );

    // Si la página vuelve del historial, la tarjeta no tiene que llegar con
    // el nombre puesto.
    void transition.finished.finally(() => {
      photo.style.removeProperty("view-transition-name");
      photo.style.removeProperty("view-transition-class");
    });
  }

  return (
    <Link
      href={href}
      onClick={handleClick}
      data-enlace-tarjeta
      className={className}
    >
      {children}
    </Link>
  );
}

/**
 * El cuadrado grande del esqueleto de la ficha: la foto si se llegó tocando
 * la tarjeta de este producto, o el esqueleto de siempre.
 */
export function ArrivingPhoto({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const slug = usePathname().split("/")[2];
  if (!lastTapped || lastTapped.slug !== slug) return children;

  return (
    <div className={className} {...photoArrival(slug)}>
      {/* `<img>`: la URL es la que ya bajó la tarjeta; `next/image` pediría otra. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={lastTapped.src} alt="" className="size-full object-contain" />
    </div>
  );
}
