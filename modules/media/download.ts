import "server-only";

import { sql } from "drizzle-orm";
import sharp from "sharp";

import { db } from "@/db";
import { slugify } from "@/lib/slug";
import { getStorage } from "@/lib/storage";
import { buildZip, type ZipEntry } from "@/lib/zip";
import { fileKey } from "@/modules/media/sizes";

// Las fotos de un producto en un zip (TECHNICAL-SPEC §9.7). Solo las propias
// de cada color: las reutilizadas (§9.5) ya van en la carpeta del otro.

export type ProductPhoto = {
  /** `null` = la variante única: sin carpeta. */
  color: string | null;
  storageKey: string;
};

export type ProductPhotos = { slug: string; photos: ProductPhoto[] };

/** `null` = el producto no existe. */
export async function readProductPhotos(
  productId: string,
): Promise<ProductPhotos | null> {
  const [product] = await db.execute<{ slug: string }>(sql`
    SELECT slug FROM products WHERE id = ${productId}`);
  if (!product) return null;

  const photos = await db.execute<ProductPhoto>(sql`
    SELECT c.name        AS color,
           i.storage_key AS "storageKey"
      FROM variant_images i
      JOIN product_variants v ON v.id = i.variant_id
      LEFT JOIN variant_colors c ON c.variant_id = v.id
     WHERE v.product_id = ${productId}
     -- El mismo orden que el panel: colores por su orden y nombre, y las
     -- fotos de cada uno con la portada primero.
     ORDER BY v.sort_order,
              immutable_unaccent(lower(coalesce(c.name, ''))),
              v.id,
              i.sort_order,
              i.created_at`);

  return { slug: product.slug, photos: [...photos] };
}

/** Si dos colores dieran la misma carpeta, el segundo lleva `-2` para no pisarse. */
export function zipEntryNames(photos: readonly ProductPhoto[]): string[] {
  const folderOf = new Map<string, string>();
  const used = new Set<string>();
  const counts = new Map<string, number>();

  return photos.map(({ color }) => {
    let folder = "";
    if (color !== null) {
      let chosen = folderOf.get(color);
      if (chosen === undefined) {
        const base = slugify(color) || "color";
        chosen = base;
        for (let i = 2; used.has(chosen); i++) chosen = `${base}-${i}`;
        used.add(chosen);
        folderOf.set(color, chosen);
      }
      folder = chosen;
    }
    const n = (counts.get(folder) ?? 0) + 1;
    counts.set(folder, n);
    return folder ? `${folder}/${n}.jpg` : `${n}.jpg`;
  });
}

/** Cuántas se leen y convierten a la vez: sharp ya usa varios hilos. */
const CONCURRENCY = 4;

export async function toJpg(webp: Buffer): Promise<Buffer> {
  return sharp(webp)
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer();
}

/** El zip entero, o `null` si el producto no tiene ninguna foto. */
export async function photosZip({
  photos,
}: ProductPhotos): Promise<Buffer | null> {
  if (photos.length === 0) return null;
  const names = zipEntryNames(photos);
  const files: ZipEntry[] = new Array(photos.length);

  for (let from = 0; from < photos.length; from += CONCURRENCY) {
    await Promise.all(
      photos.slice(from, from + CONCURRENCY).map(async (photo, i) => {
        const webp = await getStorage().get(
          fileKey(photo.storageKey, "detail"),
        );
        files[from + i] = {
          name: names[from + i],
          data: await toJpg(webp),
        };
      }),
    );
  }
  return buildZip(files);
}
