// Fijas en el código: desde el panel se edita solo el texto. Sin `server-only`
// porque lo importan el pie y las solapas del panel.

export const LEGAL_PAGES = [
  { slug: "como-comprar", title: "Cómo comprar" },
  { slug: "garantias", title: "Garantías y devoluciones" },
  { slug: "terminos", title: "Términos y condiciones" },
  { slug: "privacidad", title: "Política de privacidad" },
] as const;

export type LegalSlug = (typeof LEGAL_PAGES)[number]["slug"];

export function legalPage(slug: string) {
  return LEGAL_PAGES.find((p) => p.slug === slug) ?? null;
}
