import Link from "next/link";

import { HorizontalLogo } from "@/components/shop/logo";
import { FacebookIcon, InstagramIcon } from "@/components/ui/social-icons";
import { LEGAL_PAGES } from "@/modules/content/legal-pages";
import type { SocialLinks } from "@/modules/settings/queries";

/** Pie de la tienda (DESIGN-REFERENCE §5.1). */

export type FooterPaymentMethod = { id: string; name: string };

const legal = (slug: string) => {
  const p = LEGAL_PAGES.find((p) => p.slug === slug)!;
  return { href: `/legales/${p.slug}`, title: p.title };
};

const GROUPS = [
  {
    title: "Tienda",
    links: [
      { href: "/productos", title: "Productos" },
      { href: "/categorias", title: "Categorías" },
      { href: "/nosotros", title: "Nosotros" },
    ],
  },
  {
    title: "Ayuda",
    links: [
      { href: "/contacto", title: "Contacto" },
      legal("como-comprar"),
      legal("garantias"),
      // Lleva a «Mis compras», donde un pedido activo se cancela (RF-23).
      { href: "/mi-cuenta/compras", title: "Botón de arrepentimiento" },
    ],
  },
  {
    title: "Legales",
    links: [
      legal("terminos"),
      legal("privacidad"),
      // Requisito legal: la baja tiene que estar a la vista (RF-34).
      { href: "/mi-cuenta#baja", title: "Dar de baja mi cuenta" },
    ],
  },
];

const GROUP_TITLE_CLASSES =
  "text-caption font-semibold tracking-wide text-ink-inverse uppercase";

export function SiteFooter({
  paymentMethods = [],
  socialLinks = { facebook: null, instagram: null },
}: {
  paymentMethods?: FooterPaymentMethod[];
  socialLinks?: SocialLinks;
}) {
  const profiles = [
    { network: "Instagram", href: socialLinks.instagram, Icon: InstagramIcon },
    { network: "Facebook", href: socialLinks.facebook, Icon: FacebookIcon },
  ].flatMap((p) => (p.href ? [{ ...p, href: p.href }] : []));

  return (
    <footer className="mt-20 bg-ink text-ink-inverse">
      <div className="mx-auto max-w-shop px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-8 md:flex-row md:justify-between md:gap-10">
          <div className="flex max-w-sm flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              {/* Versión clara: el burdeos no se lee sobre este fondo. */}
              <HorizontalLogo light className="self-start" />
              {/* El eslogan en su forma canónica: acá no rota. */}
              <p className="text-body text-white/85">
                Ana vende, vos elegís la tecnología.
              </p>
            </div>
            {profiles.length > 0 && (
              // `-ml-2.5`: alinea el primer ícono con el isotipo y no con su aire.
              <ul aria-label="Redes sociales" className="-ml-2.5 flex gap-1">
                {profiles.map(({ network, href, Icon }) => (
                  <li key={network}>
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`AnaVende en ${network}`}
                      className="flex size-11 items-center justify-center rounded-pill text-white/75 transition-colors duration-150 hover:bg-white/10 hover:text-ink-inverse"
                    >
                      <Icon className="size-5" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-body-sm text-white/65">
              Tu tienda de confianza para productos de tecnología y accesorios.
            </p>
          </div>

          {/* En el teléfono, un grupo debajo del otro. */}
          <div className="flex flex-col gap-6 md:flex-row md:gap-16">
            {GROUPS.map((group) => (
              <nav
                key={group.title}
                aria-label={group.title}
                className="flex flex-col gap-3 max-md:gap-1"
              >
                <h2 className={GROUP_TITLE_CLASSES}>{group.title}</h2>
                {/*
                  40px por fila en teléfono y no 44, a propósito (sobra para
                  WCAG 2.5.8). Sin `TOUCH_AREA`: se metería en la fila vecina.
                */}
                <ul className="flex flex-col gap-2 max-md:gap-0">
                  {group.links.map((l) => (
                    <li key={l.href}>
                      <Link
                        href={l.href}
                        className="inline-flex items-center rounded-pill text-body-sm text-white/70 underline-offset-4 transition-colors duration-150 max-md:min-h-10 hover:text-ink-inverse hover:underline"
                      >
                        {l.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>

          {paymentMethods.length > 0 && (
            <div className="flex flex-col gap-3">
              <h2 className={GROUP_TITLE_CLASSES}>Medios de pago</h2>
              <ul className="flex flex-wrap gap-2">
                {paymentMethods.map((m) => (
                  <li
                    key={m.id}
                    className="rounded-pill bg-white/10 px-3 py-1 text-body-sm text-white/85"
                  >
                    {m.name}
                  </li>
                ))}
              </ul>
              <p className="text-caption text-white/50">
                El pago se coordina por WhatsApp: la página no cobra en línea.
              </p>
            </div>
          )}
        </div>

        <p className="mt-8 border-t border-white/10 pt-6 text-caption text-white/50 md:mt-10">
          © {new Date().getFullYear()} AnaVende
        </p>
      </div>
    </footer>
  );
}
