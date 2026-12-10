import { z } from "zod";

import { LEGAL_PAGES } from "@/modules/content/legal-pages";

// Lo importa el formulario (TS §6.4). El esquema que sanea y mide está en
// `schemas.server.ts`: el sanitizador arrastra el parseador.

export const legalSlug = z.enum(LEGAL_PAGES.map((p) => p.slug));

/** En el navegador, solo texto: vacía y demasiado larga lo dice el servidor. */
export const legalFormInput = z.object({
  slug: legalSlug,
  content: z.string(),
});
