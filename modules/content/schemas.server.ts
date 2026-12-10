import "server-only";

import { z } from "zod";

import { LEGAL_TEXT_LIMIT } from "@/modules/content/limits";
import { textLength, sanitizeMarkdown } from "@/modules/content/markdown";
import { legalSlug } from "@/modules/content/schemas";

/** `server-only`: sanitiza al validar, y el sanitizador arrastra el parseador. */
export const legalText = z.object({
  slug: legalSlug,
  content: z
    .string()
    .transform(sanitizeMarkdown)
    // Vacía no: el pie enlaza a las cuatro.
    .refine((md) => textLength(md) > 0, {
      message: "La página no puede quedar vacía.",
    })
    .refine((md) => textLength(md) <= LEGAL_TEXT_LIMIT, {
      message: `El texto no puede pasar de ${LEGAL_TEXT_LIMIT.toLocaleString("es-AR")} caracteres.`,
    }),
});
