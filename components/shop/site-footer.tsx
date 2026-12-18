import Image from "next/image";
import Link from "next/link";

import { LogoMark } from "@/components/shop/logo";
import { FacebookIcon, InstagramIcon } from "@/components/ui/social-icons";
import { LEGAL_PAGES } from "@/modules/content/legal-pages";
import type { SocialLinks } from "@/modules/settings/queries";

/** Pie de la tienda (DESIGN-REFERENCE §5.1). */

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
  socialLinks = { facebook: null, instagram: null },
  dataFiscalUrl = null,
}: {
  socialLinks?: SocialLinks;
  /** Sin enlace, el pie no muestra Data Fiscal (RF-29). */
  dataFiscalUrl?: string | null;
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
            {/* El isotipo en burdeos sobre una placa, y el nombre al costado (DR §5.1). */}
            <div className="flex items-center gap-3.5">
              <span className="flex size-15 shrink-0 items-center justify-center rounded-[14px] bg-white">
                <LogoMark className="size-10.5" />
              </span>
              <div className="flex flex-col gap-0.5">
                <p className="text-[1.625rem] leading-tight font-semibold tracking-[-0.03em] text-ink-inverse">
                  AnaVende
                </p>
                {/* El eslogan partido: el nombre de arriba ya dice «Ana vende» (DR §2.4). */}
                <p className="text-body text-white/85">
                  Vos elegís la tecnología.
                </p>
              </div>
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
        </div>

        <div className="mt-8 flex flex-col gap-5 border-t border-white/10 pt-6 sm:flex-row sm:items-center sm:justify-between md:mt-10">
          <p className="text-caption text-white/50">
            © {new Date().getFullYear()} AnaVende
          </p>
          {dataFiscalUrl ? (
            <a
              href={dataFiscalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="self-start rounded-[4px] sm:self-auto"
            >
              <Image
                src="/marca/data-fiscal.jpg"
                alt="Data Fiscal: los datos fiscales de AnaVende en ARCA (se abre en otra pestaña)"
                width={239}
                height={327}
                className="h-20 w-auto"
              />
            </a>
          ) : null}
        </div>
      </div>
    </footer>
  );
}
