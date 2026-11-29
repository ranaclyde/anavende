"use client";

import { Menu, User } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";

import { Logo } from "@/components/shop/logo";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { Scene } from "@/lib/scenes";
import { cn } from "@/lib/utils";

/**
 * La navegación de la tienda (DESIGN-REFERENCE §5.1), la misma en escritorio
 * y en el teléfono. «Ofertas» es el catálogo con el filtro de descuento, así
 * que «Productos» se marca solo cuando ese filtro no está.
 */
const LINKS = [
  {
    href: "/productos",
    label: "Productos",
    isActive: (path: string, onSale: boolean) =>
      (path === "/productos" && !onSale) || path.startsWith("/productos/"),
  },
  {
    href: "/categorias",
    label: "Categorías",
    isActive: (path: string) =>
      path === "/categorias" || path.startsWith("/categorias/"),
  },
  {
    href: "/productos?oferta=1",
    label: "Ofertas",
    isActive: (path: string, onSale: boolean) =>
      path === "/productos" && onSale,
  },
  {
    href: "/contacto",
    label: "Contacto",
    isActive: (path: string) => path === "/contacto",
  },
];

function useActiveLink(): number {
  const path = usePathname();
  const onSale = useSearchParams().get("oferta") === "1";
  return LINKS.findIndex((e) => e.isActive(path, onSale));
}

/** Los bordes de la píldora, medidos desde cada lado de la lista. */
type Bounds = { left: number; right: number; movingRight: boolean };

/**
 * Los enlaces de escritorio, con una píldora que sigue al mouse y al foco y
 * viaja como una gota: el borde de adelante llega antes que el de atrás, así
 * que se estira en el viaje. Al hacer clic suelta una ráfaga de puntos.
 */
export function MainNav() {
  const isActive = useActiveLink();
  const [hovered, setHovered] = useState<number | null>(null);
  const target = hovered ?? isActive;

  const listRef = useRef<HTMLUListElement>(null);
  const linkRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const [bounds, setBounds] = useState<Bounds | null>(null);
  // La primera vez que aparece no viaja: se enciende en su lugar.
  const [travels, setTravels] = useState(false);
  const lastBounds = useRef<Bounds | null>(null);

  // Antes de pintar, o se vería un cuadro con la píldora en el enlace
  // anterior. Se remide si la lista cambia de ancho al cargar la fuente.
  useLayoutEffect(() => {
    const ul = listRef.current;
    if (!ul) return;
    function measure() {
      const el = target >= 0 ? linkRefs.current[target] : null;
      if (!ul || !el) {
        lastBounds.current = null;
        setTravels(false);
        return;
      }
      const previous = lastBounds.current;
      // Contra la lista y no `offsetLeft`, que mide contra el `<li>`.
      const linkRect = el.getBoundingClientRect();
      const listRect = ul.getBoundingClientRect();
      const left = linkRect.left - listRect.left;
      const nextBounds = {
        left,
        right: listRect.right - linkRect.right,
        movingRight: previous === null || left >= previous.left,
      };
      lastBounds.current = nextBounds;
      setTravels(previous !== null);
      setBounds(nextBounds);
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(ul);
    return () => observer.disconnect();
  }, [target]);

  function burst(el: HTMLElement) {
    const ul = listRef.current;
    if (!ul || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const linkRect = el.getBoundingClientRect();
    const listRect = ul.getBoundingClientRect();
    const x = linkRect.left - listRect.left + linkRect.width / 2;
    const y = linkRect.top - listRect.top + linkRect.height / 2;
    for (let i = 0; i < 8; i++) {
      const dot = document.createElement("span");
      dot.setAttribute("aria-hidden", "true");
      dot.className =
        "pointer-events-none absolute size-2 rounded-pill bg-brand";
      dot.style.left = `${x - 4}px`;
      dot.style.top = `${y - 4}px`;
      ul.appendChild(dot);
      const angle = (i / 8) * Math.PI * 2 + Math.random() * 0.4;
      const radius = 26 + Math.random() * 16;
      const dx = Math.cos(angle) * (linkRect.width / 2 + radius * 0.6);
      const dy = Math.sin(angle) * radius * 0.7;
      dot
        .animate(
          [
            { transform: "translate(0, 0) scale(0.4)", opacity: 0 },
            {
              transform: `translate(${dx * 0.7}px, ${dy * 0.7}px) scale(1)`,
              opacity: 1,
              offset: 0.35,
            },
            {
              transform: `translate(${dx}px, ${dy}px) scale(0)`,
              opacity: 0,
            },
          ],
          {
            duration: 640 + Math.random() * 200,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          },
        )
        .finished.finally(() => dot.remove());
    }
  }

  const fast = "220ms cubic-bezier(0.22, 1, 0.36, 1)";
  const slow = "560ms cubic-bezier(0.22, 1, 0.36, 1)";

  return (
    <nav aria-label="Principal" className="hidden md:block">
      <ul
        ref={listRef}
        className="relative flex items-center"
        onPointerLeave={() => setHovered(null)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setHovered(null);
        }}
      >
        <li
          aria-hidden
          className="pointer-events-none absolute inset-y-0 rounded-pill bg-brand-tint"
          style={{
            left: bounds?.left ?? 0,
            right: bounds?.right ?? 0,
            opacity: target >= 0 && bounds ? 1 : 0,
            transition: travels
              ? bounds?.movingRight
                ? `left ${slow}, right ${fast}, opacity 150ms`
                : `left ${fast}, right ${slow}, opacity 150ms`
              : "opacity 150ms",
          }}
        />
        {LINKS.map((link, i) => (
          <li key={link.href} className="relative">
            <Link
              ref={(el) => {
                linkRefs.current[i] = el;
              }}
              href={link.href}
              aria-current={i === isActive ? "page" : undefined}
              onPointerEnter={(e) => {
                if (e.pointerType === "mouse") setHovered(i);
              }}
              onFocus={() => setHovered(i)}
              onClick={(e) => burst(e.currentTarget)}
              className={cn(
                "flex h-10 items-center rounded-pill px-4 text-body-sm transition-colors duration-200",
                i === target ? "text-brand" : "text-ink-secondary",
                i === isActive && "font-medium",
              )}
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** El menú del teléfono, con la cuenta fija abajo de todo. */
export function MobileMenu({
  userName,
  userFace = null,
  scene,
}: {
  userName?: string | null;
  userFace?: React.ReactNode;
  scene?: Scene | null;
}) {
  const isActive = useActiveLink();
  const [open, setOpen] = useState(false);

  const rowClasses =
    "flex h-12 items-center rounded-pill px-4 text-body text-ink transition-colors duration-150 hover:bg-surface-sunken";

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger className="-ml-2 grid size-11 place-items-center rounded-pill text-ink-secondary transition-colors duration-150 hover:bg-surface-sunken hover:text-ink md:hidden">
        <Menu aria-hidden className="size-5" />
        <span className="sr-only">Abrir el menú</span>
      </SheetTrigger>
      <SheetContent side="izquierda" closeLabel="Cerrar el menú">
        <SheetHeader className="border-b-0">
          <SheetTitle className="sr-only">Menú</SheetTitle>
          <Logo scene={scene} />
        </SheetHeader>
        <SheetBody className="flex flex-col gap-6 px-4 pt-2">
          <nav aria-label="Principal">
            <ul className="flex flex-col gap-1">
              {LINKS.map((link, i) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={i === isActive ? "page" : undefined}
                    onClick={() => setOpen(false)}
                    className={cn(
                      rowClasses,
                      "text-heading",
                      i === isActive &&
                        "bg-brand-tint text-brand hover:bg-brand-tint",
                    )}
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </SheetBody>
        <div className="shrink-0 border-t border-border px-4 py-3">
          <Link
            href={userName ? "/mi-cuenta" : "/ingresar"}
            onClick={() => setOpen(false)}
            className={cn(rowClasses, "gap-3")}
          >
            {userFace ? (
              <span className="-ml-1.5 flex">{userFace}</span>
            ) : (
              <User
                aria-hidden
                className="size-5 shrink-0 text-ink-secondary"
              />
            )}
            <span className="truncate">{userName ?? "Ingresar"}</span>
          </Link>
        </div>
      </SheetContent>
    </Sheet>
  );
}
