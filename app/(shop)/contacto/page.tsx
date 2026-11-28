import { ArrowUpRight, ChevronRight, Mail } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { FacebookIcon, InstagramIcon } from "@/components/ui/social-icons";
import { WhatsAppIcon } from "@/components/ui/whatsapp-icon";
import { OPEN_GRAPH_BASE } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { whatsappLink } from "@/lib/whatsapp";
import { readSiteSettings } from "@/modules/settings/queries";

const DESCRIPTION =
  "Escribinos por WhatsApp o por email, o seguinos en Instagram y Facebook. Del otro lado está Ana.";

export const metadata: Metadata = {
  title: "Contacto",
  description: DESCRIPTION,
  alternates: { canonical: "/contacto" },
  openGraph: {
    ...OPEN_GRAPH_BASE,
    url: "/contacto",
    title: "Contacto",
    description: DESCRIPTION,
  },
};

type Channel = {
  name: string;
  /** Para qué conviene: así nadie pregunta por su pedido en Facebook. */
  purpose: string;
  href: string;
  action: string;
  Icon: React.ComponentType<{ className?: string }>;
  external: boolean;
};

const HELP_LINKS = [
  {
    href: "/legales/como-comprar",
    title: "Cómo comprar",
    subtitle: "Los dos caminos, y qué pasa después de pedir.",
  },
  {
    href: "/legales/garantias",
    title: "Garantías y devoluciones",
    subtitle: "Qué cubre la garantía y cómo se devuelve.",
  },
  {
    href: "/mi-cuenta/compras",
    title: "Seguir o cancelar un pedido",
    subtitle: "Tus pedidos están en Mis compras.",
  },
];

/**
 * Un canal sin cargar no aparece: un botón que no lleva a ningún lado es peor
 * que no tenerlo. WhatsApp es el único en verde porque es por donde se vende.
 */
export default async function ContactPage() {
  const settings = await readSiteSettings();
  const channels = channelsFrom(settings);

  return (
    <div className="mx-auto flex w-full max-w-shop flex-col gap-10 px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <header className="flex flex-col gap-2">
        <h1 id="titulo" className="text-title text-ink">
          Contacto
        </h1>
        <p className="text-body text-ink-secondary">
          Del otro lado está Ana. Elegí por dónde te queda más cómodo.
        </p>
      </header>

      {channels.length > 0 ? (
        <ul
          aria-labelledby="titulo"
          className="flex flex-col divide-y divide-border rounded-card bg-surface px-5 shadow-md sm:px-6"
        >
          {channels.map((channel) => (
            <ChannelRow key={channel.name} {...channel} />
          ))}
        </ul>
      ) : (
        <p className="rounded-card bg-surface p-6 text-body text-ink-secondary shadow-md">
          Estamos cargando nuestros datos de contacto. Volvé en un rato.
        </p>
      )}

      <section aria-labelledby="ayuda" className="flex flex-col gap-3">
        <h2 id="ayuda" className="text-heading text-ink">
          Quizás ya está respondido
        </h2>
        <ul className="flex flex-col">
          {HELP_LINKS.map((a) => (
            <li key={a.href} className="border-b border-border last:border-b-0">
              <Link
                href={a.href}
                className="group flex min-h-14 items-center justify-between gap-3 py-3 text-ink"
              >
                <span className="flex flex-col">
                  <span className="text-body font-medium">{a.title}</span>
                  <span className="text-body-sm text-ink-secondary">
                    {a.subtitle}
                  </span>
                </span>
                <ChevronRight
                  aria-hidden
                  className="size-5 shrink-0 text-ink-tertiary transition-transform duration-200 motion-safe:group-hover:translate-x-0.5"
                />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function ChannelRow({ name, purpose, href, action, Icon, external }: Channel) {
  const isWhatsApp = name === "WhatsApp";

  return (
    <li className="flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:gap-5">
      <span className="flex flex-1 items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-pill bg-canvas">
          {/* El de WhatsApp trae su verde; los demás van en tinta. */}
          <Icon className={cn("size-5", !isWhatsApp && "text-ink")} />
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-body font-medium text-ink">{name}</span>
          <span className="text-body-sm text-ink-secondary">{purpose}</span>
        </span>
      </span>
      {/* En el teléfono, alineado con el texto: 44 del disco más 16. */}
      <Button
        asChild
        variant={isWhatsApp ? "whatsapp" : "secondary"}
        className="min-w-0 max-sm:ml-15 sm:shrink-0"
      >
        <a
          href={href}
          {...(external
            ? { target: "_blank", rel: "noopener noreferrer" }
            : {})}
        >
          <span className="truncate">{action}</span>
          {external && !isWhatsApp ? <ArrowUpRight aria-hidden /> : null}
        </a>
      </Button>
    </li>
  );
}

function channelsFrom(
  c: Awaited<ReturnType<typeof readSiteSettings>>,
): Channel[] {
  if (!c) return [];

  const channels: (Channel | null)[] = [
    {
      name: "WhatsApp",
      purpose: "Consultas, pedidos y entregas. Es lo más rápido.",
      href: whatsappLink(c.whatsappNumber, "Hola, tengo una consulta."),
      action: "Escribir",
      Icon: WhatsAppIcon,
      external: true,
    },
    {
      name: "Email",
      purpose:
        "Para algo largo, o si tenés que mandar una foto o un comprobante.",
      href: `mailto:${c.adminNotificationEmail}`,
      action: c.adminNotificationEmail,
      Icon: Mail,
      external: false,
    },
    c.instagramUrl
      ? {
          name: "Instagram",
          purpose: "Lo que va entrando, antes de que llegue a la tienda.",
          href: c.instagramUrl,
          action: "Seguir",
          Icon: InstagramIcon,
          external: true,
        }
      : null,
    c.facebookUrl
      ? {
          name: "Facebook",
          purpose: "Novedades y publicaciones.",
          href: c.facebookUrl,
          action: "Ver página",
          Icon: FacebookIcon,
          external: true,
        }
      : null,
  ];

  return channels.filter((channel) => channel !== null);
}
