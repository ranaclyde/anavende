import "server-only";

import sharp from "sharp";

import { domainError } from "@/lib/errors";
import { applyWatermark, type ReadyLayer } from "@/modules/media/watermark";
import { WATERMARKED_SUFFIXES, SIZES, type Size } from "@/modules/media/sizes";
import { validateFile } from "@/modules/media/validate";

// Se convierte al subir y no al servir (TECHNICAL-SPEC §9.0): el original no
// se guarda ni se sirve nunca.

/** El `--brand` de DESIGN-REFERENCE §3.1, el mismo fondo de `scripts/derivar-og.mts`. */
const OG_BACKGROUND = { r: 0x83, g: 0x28, b: 0x33, alpha: 1 };

/**
 * Para la memoria del servidor (TECHNICAL-SPEC R3). Vale para todo el proceso:
 * `/_next/image` usa el mismo sharp, y `next.config.ts` le pide lo mismo
 * (`imgOptConcurrency`, `imgOptOperationCache`) o pisaría estos valores.
 * La otra mitad es `MALLOC_ARENA_MAX=2` en el `Dockerfile`.
 */
sharp.concurrency(1);
sharp.cache(false);

export type Version = {
  suffix: string;
  body: Buffer;
  width: number;
  height: number;
  bytes: number;
};

export type ProcessedImage = {
  versions: Version[];
  /** Los de la versión de galería más ancha. */
  width: number;
  height: number;
  bytes: number;
};

export async function processImage(
  input: Buffer,
  sizes: readonly Size[] = SIZES,
  /** Solo las fotos de producto; se aplica a `WATERMARKED_SUFFIXES`. */
  watermarkLayers: readonly ReadyLayer[] = [],
): Promise<ProcessedImage> {
  validateFile(input);

  // Segunda puerta, después de los magic bytes: firma correcta y contenido
  // corrupto mueren acá con un mensaje claro.
  let original;
  try {
    original = await sharp(input).metadata();
  } catch {
    original = null;
  }

  if (!original?.width || !original.height) {
    throw domainError("VALIDATION", {
      message: "No pudimos leer esa imagen. Puede estar dañada.",
    });
  }

  // Una versión tras otra: cada una lee el original entero, y en paralelo el
  // pico de memoria se multiplica.
  const versions: Version[] = [];
  for (const { suffix, width, height, quality, format, square } of sizes) {
    // `autoOrient` antes de redimensionar. Sin `keepMetadata`, sharp descarta
    // el resto del EXIF, incluidas las coordenadas (§16).
    const resized = sharp(input)
      .autoOrient()
      .resize(
        height
          ? // `og`: lienzo fijo; `contain` deja la foto entera sobre el burdeos.
            {
              width: width,
              height: height,
              fit: "contain",
              background: OG_BACKGROUND,
              withoutEnlargement: true,
            }
          : square
            ? // `attention` suele encontrar la cara; centrado, un retrato
              // vertical perdía la frente. Sin `withoutEnlargement`: una foto
              // de menos de 256px saldría con su proporción y el círculo la
              // deformaría.
              {
                width: width,
                height: width,
                fit: "cover",
                position: sharp.strategy.attention,
              }
            : { width: width, fit: "inside", withoutEnlargement: true },
      );

    // Con marca, primero a píxeles crudos: el tamaño de cada capa sale del
    // tamaño final.
    const withWatermark =
      watermarkLayers.length > 0 &&
      format !== "jpeg" &&
      WATERMARKED_SUFFIXES.has(suffix);
    const pipeline = withWatermark
      ? await applyWatermark(
          await resized.raw().toBuffer({ resolveWithObject: true }),
          watermarkLayers,
        )
      : resized;

    const { data, info } = await (
      format === "jpeg"
        ? // Sin aplanar, JPEG pone negro donde había transparencia.
          pipeline
            .flatten({ background: OG_BACKGROUND })
            .jpeg({ quality: quality })
        : pipeline.webp({ quality: quality })
    ).toBuffer({ resolveWithObject: true });

    versions.push({
      suffix,
      body: data,
      // Del resultado, no del cálculo: con `withoutEnlargement` puede ser más chica.
      width: info.width,
      height: info.height,
      bytes: info.size,
    });
  }

  // Las de lienzo fijo (`og`) no cuentan: con una foto chica, 1200×630 pasaría
  // por la más grande. El respaldo no sobra: si se piden solo versiones de
  // lienzo fijo no hay ninguna de galería, y reducir un arreglo vacío revienta.
  const gallerySuffixes = new Set(
    sizes.filter((t) => !t.height).map((t) => t.suffix),
  );
  const candidates = versions.filter((v) => gallerySuffixes.has(v.suffix));
  const largest = (candidates.length > 0 ? candidates : versions).reduce(
    (a, b) => (b.width > a.width ? b : a),
  );

  return {
    versions,
    width: largest.width,
    height: largest.height,
    bytes: largest.bytes,
  };
}
