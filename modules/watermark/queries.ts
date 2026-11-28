import "server-only";

import { desc, eq } from "drizzle-orm";

import { db } from "@/db";
import { productVariants, products, variantImages } from "@/db/schema/catalog";
import { watermarkImages } from "@/db/schema/settings";
import { getStorage } from "@/lib/storage";
import {
  watermarkFile,
  isEnabled,
  readLayers,
  type SavedLayer,
} from "@/modules/watermark/service";

export { isEnabled as isWatermarkEnabled };

export type LibraryImage = {
  id: string;
  name: string;
  url: string;
  width: number;
  height: number;
};

export type SamplePhoto = { id: string; product: string };

export type AdminWatermark = {
  enabled: boolean;
  library: LibraryImage[];
  layers: SavedLayer[];
  sample: SamplePhoto | null;
};

/** Sin marca: con una marcada, la vista previa pondría la marca encima de otra. */
async function latestUnwatermarkedPhoto(): Promise<SamplePhoto | null> {
  const [row] = await db
    .select({ id: variantImages.id, product: products.name })
    .from(variantImages)
    .innerJoin(productVariants, eq(productVariants.id, variantImages.variantId))
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(eq(variantImages.hasWatermark, false))
    .orderBy(desc(variantImages.createdAt))
    .limit(1);
  return row ?? null;
}

export async function readWatermark(): Promise<AdminWatermark> {
  const [enabled, rows, layers, sample] = await Promise.all([
    isEnabled(),
    db.select().from(watermarkImages).orderBy(desc(watermarkImages.createdAt)),
    readLayers(),
    latestUnwatermarkedPhoto(),
  ]);

  const store = getStorage();
  return {
    enabled,
    layers,
    sample,
    library: rows.map((f) => ({
      id: f.id,
      name: f.name,
      url: store.publicUrl(watermarkFile(f.storageKey)),
      width: f.width,
      height: f.height,
    })),
  };
}
