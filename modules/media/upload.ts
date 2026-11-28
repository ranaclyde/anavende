import "server-only";

import { eq, sql } from "drizzle-orm";

import { db } from "@/db";
import {
  brands,
  categories,
  productVariants,
  variantImages,
} from "@/db/schema/catalog";
import { paymentMethods } from "@/db/schema/settings";
import { userProfiles } from "@/db/schema/users";
import { domainError } from "@/lib/errors";
import { getStorage } from "@/lib/storage";
import { layersForUpload } from "@/modules/watermark/service";
import { processImage } from "@/modules/media/process";
import {
  variantImageKey,
  avatarKeyFor,
  logoKeyFor,
  fileKey,
  MAX_PER_VARIANT,
  SIZES,
  LOGO_SIZES,
  AVATAR_SIZES,
  mimeTypeOf,
  type LogoTarget,
  type Size,
} from "@/modules/media/sizes";

/**
 * Si una versión falla, borra las ya subidas. Devuelve las claves para que
 * quien llama las limpie si falla lo que viene después.
 */
async function uploadVersions(
  base: string,
  versions: { suffix: string; body: Buffer }[],
): Promise<string[]> {
  const store = getStorage();
  const uploaded: string[] = [];

  try {
    for (const v of versions) {
      const key = fileKey(base, v.suffix);
      // El tipo sale de la tabla: un JPEG servido como `image/webp` es lo que
      // WhatsApp no dibuja.
      await store.put(key, v.body, mimeTypeOf(v.suffix));
      uploaded.push(key);
    }
    return uploaded;
  } catch (e) {
    await deleteKeys(uploaded);
    throw e;
  }
}

/** Borra sin quejarse: en la limpieza, la excepción que importa es otra. */
async function deleteKeys(keys: string[]): Promise<void> {
  const store = getStorage();
  await Promise.all(keys.map((k) => store.delete(k).catch(() => {})));
}

function keysOf(base: string, sizes: readonly Size[]): string[] {
  return sizes.map((t) => fileKey(base, t.suffix));
}

/**
 * Síncrona (TECHNICAL-SPEC §9.1): al volver, la imagen está entera en Storage
 * y en la base, o no quedó nada. Si la limpieza falla, gana el error original.
 */

export type PublishedImage = {
  id: string;
  storageKey: string;
  width: number;
  height: number;
  bytes: number;
  sortOrder: number;
};

export async function publishVariantImage({
  productId,
  variantId,
  file,
  altText,
}: {
  productId: string;
  variantId: string;
  file: Buffer;
  altText?: string | null;
}): Promise<PublishedImage> {
  // Todo lo que hay que saber antes de convertir, para no procesar una foto
  // de 8 MB que después no entra.
  const [variantState] = await db.execute<{
    productId: string;
    imagesSourceId: string | null;
    n: number;
  }>(sql`
    SELECT v.product_id        AS "productId",
           v.images_source_id  AS "imagesSourceId",
           count(i.id)::int    AS n
      FROM ${productVariants} v
      LEFT JOIN ${variantImages} i ON i.variant_id = v.id
     WHERE v.id = ${variantId}
     GROUP BY v.id`);

  if (!variantState) throw domainError("NOT_FOUND");

  // El `productId` llega del formulario y arma la clave de Storage: sin esto,
  // el archivo quedaría en una carpeta donde nadie lo busca al borrar.
  if (variantState.productId !== productId) {
    throw domainError("NOT_FOUND");
  }

  // Una variante que reutiliza las de otra no muestra las propias (§9.5).
  if (variantState.imagesSourceId) {
    throw domainError("VALIDATION", {
      message:
        "Ese color usa las fotos de otro. Dejá de reutilizarlas para poder subirle las propias.",
    });
  }

  if (variantState.n >= MAX_PER_VARIANT) {
    throw domainError("VALIDATION", {
      message: `Ese color ya tiene ${MAX_PER_VARIANT} fotos, que son las que entran. Borrá una para subir otra.`,
    });
  }

  const watermarkLayers = await layersForUpload();
  const processed = await processImage(file, undefined, watermarkLayers);

  // El id se genera acá porque la clave de Storage lo necesita antes de la fila.
  const imageId = crypto.randomUUID();
  const base = variantImageKey(productId, variantId, imageId);

  const uploaded = await uploadVersions(base, processed.versions);

  try {
    const [row] = await db
      .insert(variantImages)
      .values({
        variantId,
        storageKey: base,
        altText: altText ?? null,
        width: processed.width,
        height: processed.height,
        bytes: processed.bytes,
        sortOrder: variantState.n,
        hasWatermark: watermarkLayers.length > 0,
      })
      .returning();

    return {
      id: row.id,
      storageKey: row.storageKey,
      width: row.width,
      height: row.height,
      bytes: row.bytes,
      sortOrder: row.sortOrder,
    };
  } catch (e) {
    await deleteKeys(uploaded);
    throw e;
  }
}

/**
 * No es cosmética: la próxima subida toma la cantidad como `sortOrder`, y con
 * huecos dos imágenes quedarían con el mismo número y la portada cambiaría sola.
 */
async function renumber(variantId: string): Promise<void> {
  await db.execute(sql`
    WITH ordenadas AS (
      SELECT id,
             row_number() OVER (ORDER BY sort_order, created_at) - 1 AS n
        FROM ${variantImages}
       WHERE variant_id = ${variantId}
    )
    UPDATE ${variantImages} i
       SET sort_order = o.n
      FROM ordenadas o
     WHERE i.id = o.id AND i.sort_order <> o.n`);
}

/**
 * Primero la fila y después los archivos: al revés, un fallo en el medio
 * dejaría una imagen rota en la ficha.
 */
export async function deleteVariantImage(imageId: string): Promise<void> {
  const [row] = await db
    .delete(variantImages)
    .where(eq(variantImages.id, imageId))
    .returning({
      storageKey: variantImages.storageKey,
      variantId: variantImages.variantId,
    });

  if (!row) throw domainError("NOT_FOUND");

  await renumber(row.variantId);

  // La fila ya no está: si algún archivo sobrevive es basura, no un error.
  await deleteKeys(keysOf(row.storageKey, SIZES));
}

/**
 * La principal es la de la posición 0 (TECHNICAL-SPEC §5.4). Llega el orden
 * completo: si no coincide con lo que hay en la base, se rechaza entero.
 */
export async function reorderVariantImages(
  variantId: string,
  ids: string[],
): Promise<void> {
  await db.transaction(async (tx) => {
    const current = await tx
      .select({ id: variantImages.id })
      .from(variantImages)
      .where(eq(variantImages.variantId, variantId));

    const stored = new Set(current.map((f) => f.id));
    const requested = new Set(ids);

    if (
      stored.size !== requested.size ||
      ids.length !== requested.size ||
      ids.some((id) => !stored.has(id))
    ) {
      throw domainError("VALIDATION", {
        message:
          "Las imágenes cambiaron mientras las ordenabas. Actualizá la página y probá de nuevo.",
      });
    }

    // Una sentencia y no una por imagen, para no dejar la galería a medio
    // ordenar. Los ids van como parámetros aunque ya se comprobaron.
    const orderValues = sql.join(
      ids.map((id, i) => sql`(${id}::uuid, ${i}::int)`),
      sql`, `,
    );

    await tx.execute(sql`
      UPDATE ${variantImages} i
         SET sort_order = o.n
        FROM (VALUES ${orderValues}) AS o(id, n)
       WHERE i.id = o.id AND i.variant_id = ${variantId}`);
  });
}

/**
 * Se leen antes del DELETE: después `variant_images` cae por cascada y las
 * claves se van con ella.
 */
export async function variantKeys(variantId: string): Promise<string[]> {
  const rows = await db
    .select({ storageKey: variantImages.storageKey })
    .from(variantImages)
    .where(eq(variantImages.variantId, variantId));

  return rows.flatMap((f) => keysOf(f.storageKey, SIZES));
}

export async function productKeys(productId: string): Promise<string[]> {
  const rows = await db.execute<{ storageKey: string }>(sql`
    SELECT i.storage_key AS "storageKey"
      FROM ${variantImages} i
      JOIN ${productVariants} v ON v.id = i.variant_id
     WHERE v.product_id = ${productId}`);

  return rows.flatMap((f) => keysOf(f.storageKey, SIZES));
}

export function imageUrlFor(storageKey: string, suffix: string): string {
  return getStorage().publicUrl(fileKey(storageKey, suffix));
}

/**
 * Desde el dominio de la tienda y no de Storage (TECHNICAL-SPEC §9.4): desde
 * Storage WhatsApp no la dibujaba. Relativa a propósito: la completa
 * `metadataBase`.
 */
export function previewPath(storageKey: string): string {
  return `/vista-previa/${fileKey(storageKey, "og")}`;
}

// Logos: marca, medio de pago e imagen de categoría. Uno por fila, en una
// columna, y el nuevo reemplaza y borra al anterior. Una sola implementación
// porque lo delicado es el orden: subir, apuntar la fila, recién ahí borrar.

const LOGO_TARGETS: Record<
  LogoTarget,
  {
    read: (id: string) => Promise<string | null | undefined>;
    write: (id: string, logoKey: string | null) => Promise<boolean>;
  }
> = {
  marca: {
    read: async (id) =>
      (
        await db
          .select({ logoKey: brands.logoKey })
          .from(brands)
          .where(eq(brands.id, id))
      )[0]?.logoKey,
    write: async (id, logoKey) =>
      (
        await db
          .update(brands)
          .set({ logoKey, updatedAt: new Date() })
          .where(eq(brands.id, id))
          .returning({ id: brands.id })
      ).length > 0,
  },
  "medio-de-pago": {
    read: async (id) =>
      (
        await db
          .select({ logoKey: paymentMethods.logoKey })
          .from(paymentMethods)
          .where(eq(paymentMethods.id, id))
      )[0]?.logoKey,
    // `payment_methods` no tiene `updated_at` (§5.9).
    write: async (id, logoKey) =>
      (
        await db
          .update(paymentMethods)
          .set({ logoKey })
          .where(eq(paymentMethods.id, id))
          .returning({ id: paymentMethods.id })
      ).length > 0,
  },
  categoria: {
    read: async (id) =>
      (
        await db
          .select({ imageKey: categories.imageKey })
          .from(categories)
          .where(eq(categories.id, id))
      )[0]?.imageKey,
    write: async (id, imageKey) =>
      (
        await db
          .update(categories)
          .set({ imageKey, updatedAt: new Date() })
          .where(eq(categories.id, id))
          .returning({ id: categories.id })
      ).length > 0,
  },
};

/** `undefined` = la fila no existe; `null` = existe y no tiene logo. */
async function currentKey(
  target: LogoTarget,
  id: string,
): Promise<string | null | undefined> {
  return LOGO_TARGETS[target].read(id);
}

export async function publishLogo({
  target,
  id,
  file,
}: {
  target: LogoTarget;
  id: string;
  file: Buffer;
}): Promise<{ logoKey: string }> {
  const previous = await currentKey(target, id);
  if (previous === undefined) throw domainError("NOT_FOUND");

  const processed = await processImage(file, LOGO_SIZES);

  const base = logoKeyFor(target, id, crypto.randomUUID());
  const uploaded = await uploadVersions(base, processed.versions);

  try {
    await LOGO_TARGETS[target].write(id, base);
  } catch (e) {
    await deleteKeys(uploaded);
    throw e;
  }

  // El anterior se borra después de que la fila apunte al nuevo: al revés, un
  // fallo en el medio dejaría un logo roto.
  if (previous) {
    await deleteKeys(keysOf(previous, LOGO_SIZES));
  }

  return { logoKey: base };
}

/**
 * La clave se lee antes del UPDATE: `returning` devolvería el valor nuevo,
 * `null`, y los archivos quedarían sin nada que los nombre.
 */
export async function removeLogo(
  target: LogoTarget,
  id: string,
): Promise<void> {
  const previous = await currentKey(target, id);

  if (previous === undefined) throw domainError("NOT_FOUND");
  if (!previous) return;

  await LOGO_TARGETS[target].write(id, null);

  await deleteKeys(keysOf(previous, LOGO_SIZES));
}

/** Se leen antes del DELETE: después la clave se perdió con la fila. */
export async function logoKeys(
  target: LogoTarget,
  id: string,
): Promise<string[]> {
  const current = await currentKey(target, id);
  return current ? keysOf(current, LOGO_SIZES) : [];
}

export async function deleteFiles(keys: string[]): Promise<void> {
  await deleteKeys(keys);
}

export function logoUrlFor(
  logoKey: string | null,
  suffix: "thumb" | "card" = "thumb",
): string | null {
  return logoKey ? getStorage().publicUrl(fileKey(logoKey, suffix)) : null;
}

// Foto de perfil: el mismo orden que un logo, pero fuera de `LOGO_TARGETS` porque la
// escribe cada persona sobre su cuenta, con otra ruta y otro control de acceso.

async function currentAvatarKey(
  userId: string,
): Promise<string | null | undefined> {
  const [row] = await db
    .select({ avatarKey: userProfiles.avatarKey })
    .from(userProfiles)
    .where(eq(userProfiles.id, userId));
  return row?.avatarKey;
}

async function setAvatarKey(
  userId: string,
  avatarKey: string | null,
): Promise<void> {
  await db
    .update(userProfiles)
    .set({ avatarKey, updatedAt: new Date() })
    .where(eq(userProfiles.id, userId));
}

export async function publishAvatar({
  userId,
  file,
}: {
  userId: string;
  file: Buffer;
}): Promise<{ avatarKey: string }> {
  const previous = await currentAvatarKey(userId);
  if (previous === undefined) throw domainError("NOT_FOUND");

  const processed = await processImage(file, AVATAR_SIZES);

  const base = avatarKeyFor(userId, crypto.randomUUID());
  const uploaded = await uploadVersions(base, processed.versions);

  try {
    await setAvatarKey(userId, base);
  } catch (e) {
    await deleteKeys(uploaded);
    throw e;
  }

  // Después de apuntar a la nueva, como en el logo.
  if (previous) await deleteKeys(keysOf(previous, AVATAR_SIZES));

  return { avatarKey: base };
}

/** La usan «Quitar foto» y la baja ejecutada. Sin foto no hace nada. */
export async function removeAvatar(userId: string): Promise<void> {
  const previous = await currentAvatarKey(userId);
  if (!previous) return;

  await setAvatarKey(userId, null);
  await deleteKeys(keysOf(previous, AVATAR_SIZES));
}

/** Para la baja ejecutada, que borra los archivos después de confirmar su transacción. */
export async function deleteAvatarFiles(avatarKey: string): Promise<void> {
  await deleteKeys(keysOf(avatarKey, AVATAR_SIZES));
}

export function avatarUrlFor(avatarKey: string | null): string | null {
  return avatarKey
    ? getStorage().publicUrl(fileKey(avatarKey, AVATAR_SIZES[0].suffix))
    : null;
}
