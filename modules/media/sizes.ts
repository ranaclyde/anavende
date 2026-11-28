// Tamaños y nombres (TECHNICAL-SPEC §9.2). Esta tabla es la única fuente:
// la usan quien genera los archivos y quien arma la URL.
export const SIZES = [
  { suffix: "thumb", width: 200, quality: 75 },
  { suffix: "card", width: 600, quality: 78 },
  { suffix: "detail", width: 1400, quality: 82 },
  // Vista previa al compartir: la única en JPEG y con alto fijo (ver `FORMATS`).
  { suffix: "og", width: 1200, height: 630, quality: 82, format: "jpeg" },
] as const;

export type Size = {
  suffix: string;
  width: number;
  quality: number;
  height?: number;
  format?: "webp" | "jpeg";
  /** Recorta a un cuadrado. Solo la foto de perfil, que se dibuja en un círculo. */
  square?: boolean;
};
export type Suffix = (typeof SIZES)[number]["suffix"];

/**
 * WhatsApp no dibuja vistas previas en WEBP: por eso `og` sale en JPEG, y con
 * extensión `.jpg` para que Storage no confunda.
 */
const FORMATS = {
  webp: { extension: "webp" },
  jpeg: { extension: "jpg" },
} as const;

function formatOf(suffix: string): "webp" | "jpeg" {
  // El `as`: por el `as const`, TypeScript ve una unión de literales y
  // `format` solo existe en uno.
  const size = SIZES.find((t) => t.suffix === suffix) as Size | undefined;
  return size?.format ?? "webp";
}

export function mimeTypeOf(suffix: string): string {
  return `image/${formatOf(suffix)}`;
}

/** `-thumb` no lleva marca: a 200px una plantilla es una mancha. */
export const WATERMARKED_SUFFIXES: ReadonlySet<string> = new Set([
  "card",
  "detail",
]);

/**
 * Se nombran los que sí y no se excluyen los que no: una lista por exclusión
 * hereda sola cualquier tamaño que se sume a `SIZES`.
 */
export const LOGO_SIZES = SIZES.filter(
  (t) => t.suffix === "thumb" || t.suffix === "card",
) as unknown as readonly Size[];

/**
 * Aparte de `SIZES` a propósito: sumarla ahí haría que cada foto de producto
 * sacara también un recorte de perfil.
 */
export const AVATAR_SIZES: readonly Size[] = [
  { suffix: "avatar", width: 256, quality: 78, square: true },
];

/** Formatos que se aceptan en la subida (RF-17). */
export const ACCEPTED_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

/** Mebibytes, que es como lo cuenta Storage. */
export const MAX_FILE_SIZE = 10 * 1024 * 1024;

export const MAX_PER_VARIANT = 5;

/**
 * Lo que se guarda en `variant_images.storage_key`: la base sin sufijo, no la
 * URL, para no atar las filas a un backend de almacenamiento.
 */
export function variantImageKey(
  productId: string,
  variantId: string,
  imageId: string,
): string {
  return `productos/${productId}/${variantId}/${imageId}`;
}

/** La carpeta se decide acá porque el borrado ocurre lejos de la subida. */
export const LOGO_FOLDERS = {
  marca: "marcas",
  "medio-de-pago": "medios-de-pago",
  // No es un logo, pero se comporta como uno (FA-21).
  categoria: "categorias",
} as const;

export type LogoTarget = keyof typeof LOGO_FOLDERS;

export function logoKeyFor(
  target: LogoTarget,
  id: string,
  imageId: string,
): string {
  return `${LOGO_FOLDERS[target]}/${id}/${imageId}`;
}

/**
 * El `imageId` es nuevo en cada subida: con una clave fija, el navegador y las
 * cachés seguirían mostrando la foto anterior.
 */
export function avatarKeyFor(userId: string, imageId: string): string {
  return `usuarios/${userId}/${imageId}`;
}

/** `…/{imageId}-card.webp`, `…/{imageId}-og.jpg` */
export function fileKey(base: string, suffix: string): string {
  return `${base}-${suffix}.${FORMATS[formatOf(suffix)].extension}`;
}
