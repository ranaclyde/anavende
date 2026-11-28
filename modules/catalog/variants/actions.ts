"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db";
import { productVariants } from "@/db/schema/catalog";
import { action } from "@/lib/action";
import { domainError } from "@/lib/errors";
import {
  deleteFiles,
  deleteVariantImage,
  variantKeys,
  reorderVariantImages,
} from "@/modules/media/upload";
import { adjust } from "@/modules/stock/operations";
import { restockVariants } from "@/modules/catalog/variants/queries";
import {
  createVariantInput,
  editVariantInput,
  imageSourceInput,
  imageOrderInput,
  restock,
  imageIdInput,
  productIdInput,
  variantIdInput,
} from "@/modules/catalog/variants/schemas";

// El stock se cambia solo con `adjust()` de `modules/stock`, que asienta el
// movimiento (TECHNICAL-SPEC §8.3): acá no se escribe `stock_total`.

function revalidateProducts() {
  revalidatePath("/admin/productos", "layout");
}

/** Drizzle envuelve el 23505 de Postgres: hay que recorrer la cadena de `cause`. */
function isDuplicate(e: unknown): boolean {
  let current: unknown = e;
  for (let i = 0; i < 5 && current; i++) {
    if (
      typeof current === "object" &&
      "code" in current &&
      (current as { code?: unknown }).code === "23505"
    ) {
      return true;
    }
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

/** El índice único es la combinación de colores sin orden, por producto. */
function throwIfDuplicate(e: unknown): never {
  if (isDuplicate(e)) {
    throw domainError("VALIDATION", {
      message:
        "Ese color, o esa combinación de colores, ya está cargado en este producto. Editá el que ya está en vez de agregarlo de nuevo.",
    });
  }
  throw e;
}

/** RN-11b, con el color que se va a guardar: al editar puede estar cambiando. */
async function checkColors(
  productId: string,
  colorId: string | null,
  secondaryColorId: string | null,
  variantIsActive: boolean,
) {
  if (!colorId || !variantIsActive) return;

  const [row] = await db.execute<{
    productIsActive: boolean;
    colorIsActive: boolean | null;
    secondaryIsActive: boolean | null;
  }>(sql`
    SELECT p.is_active AS "productIsActive",
           (SELECT is_active FROM colors WHERE id = ${colorId}) AS "colorIsActive",
           (SELECT is_active FROM colors
             WHERE id = ${secondaryColorId}) AS "secondaryIsActive"
      FROM products p
     WHERE p.id = ${productId}`);

  if (!row) throw domainError("NOT_FOUND");

  // `null` = el color no existe.
  if (
    row.colorIsActive === null ||
    (secondaryColorId && row.secondaryIsActive === null)
  ) {
    throw domainError("NOT_FOUND", {
      message: "El color que elegiste ya no existe. Actualizá la página.",
    });
  }

  if (
    row.productIsActive &&
    (!row.colorIsActive || (secondaryColorId && !row.secondaryIsActive))
  ) {
    throw domainError("ENTITY_IN_USE", {
      message:
        "Ese color está inactivo en el catálogo, así que no puede ofrecerse en un producto activo. Activalo en «Colores», o guardalo en este producto como inactivo.",
    });
  }
}

export const addVariant = action
  .input(createVariantInput)
  .auth("admin")
  .handler(async ({ input, ctx }) => {
    await checkColors(
      input.productId,
      input.colorId,
      input.secondaryColorId,
      input.isActive,
    );

    try {
      const id = await db.transaction(async (tx) => {
        const [{ n }] = await tx.execute<{ n: number }>(sql`
          SELECT count(*)::int AS n FROM product_variants
           WHERE product_id = ${input.productId}`);

        const [row] = await tx
          .insert(productVariants)
          .values({
            productId: input.productId,
            colorId: input.colorId,
            secondaryColorId: input.secondaryColorId,
            // Nace en cero: el stock entra abajo, como movimiento.
            isActive: input.isActive,
            sortOrder: n,
          })
          .returning({ id: productVariants.id });

        await adjust(tx, {
          variantId: row.id,
          newTotal: input.stockTotal,
          actorUserId: ctx.session.profile.id,
          note: "Stock inicial al agregar el color",
        });

        return row.id;
      });

      revalidateProducts();
      return { id };
    } catch (e) {
      throwIfDuplicate(e);
    }
  });

export const editVariant = action
  .input(editVariantInput)
  .auth("admin")
  .handler(async ({ input, ctx }) => {
    // El stock no se lee acá: lo decide `adjust()` con la fila bloqueada.
    const [current] = await db.execute<{ productId: string }>(sql`
      SELECT product_id AS "productId"
        FROM product_variants WHERE id = ${input.id}`);

    if (!current) throw domainError("NOT_FOUND");

    await checkColors(
      current.productId,
      input.colorId,
      input.secondaryColorId,
      input.isActive,
    );

    try {
      await db.transaction(async (tx) => {
        await tx
          .update(productVariants)
          .set({
            colorId: input.colorId,
            secondaryColorId: input.secondaryColorId,
            isActive: input.isActive,
            updatedAt: new Date(),
          })
          .where(eq(productVariants.id, input.id));

        // No leer el reservado afuera de la transacción: otra orden puede
        // reservar en el medio y el CHECK saltaría como INTERNAL.
        await adjust(tx, {
          variantId: input.id,
          newTotal: input.stockTotal,
          actorUserId: ctx.session.profile.id,
          note: "Ajuste manual desde el panel",
        });
      });

      revalidateProducts();
      return { id: input.id };
    } catch (e) {
      throwIfDuplicate(e);
    }
  });

/** Una lectura por acción, para que la guarde el mismo envoltorio `admin`. */
export const readForRestock = action
  .input(productIdInput)
  .auth("admin")
  .handler(async ({ input }) => ({
    variants: await restockVariants(input.productId),
  }));

/** Una sola transacción: o entran todos los colores o ninguno. */
export const saveRestock = action
  .input(restock)
  .auth("admin")
  .handler(async ({ input, ctx }) => {
    const own = await db.execute<{ id: string }>(sql`
      SELECT id FROM product_variants WHERE product_id = ${input.productId}`);
    const allowedIds = new Set(own.map((v) => v.id));

    // Sin esto, una petición armada a mano movería el stock de otro producto.
    for (const adjustment of input.adjustments) {
      if (!allowedIds.has(adjustment.variantId)) throw domainError("NOT_FOUND");
    }

    await db.transaction(async (tx) => {
      for (const adjustment of input.adjustments) {
        await adjust(tx, {
          variantId: adjustment.variantId,
          newTotal: adjustment.newTotal,
          actorUserId: ctx.session.profile.id,
          note: "Reposición desde el listado",
        });
      }
    });

    revalidateProducts();
    return { count: input.adjustments.length };
  });

export const deleteVariant = action
  .input(variantIdInput)
  .auth("admin")
  .handler(async ({ input }) => {
    const [current] = await db.execute<{
      reservedStock: number;
      orders: number;
      carts: number;
    }>(sql`
      SELECT v.reserved_stock AS "reservedStock",
             (SELECT count(DISTINCT oi.order_id) FROM order_items oi
               WHERE oi.variant_id = v.id)::int AS orders,
             (SELECT count(*) FROM cart_items ci
               WHERE ci.variant_id = v.id)::int AS carts
        FROM product_variants v WHERE v.id = ${input.id}`);

    if (!current) throw domainError("NOT_FOUND");

    // Con stock reservado no se quita, y se dice qué órdenes la usan (RF-16).
    if (current.reservedStock > 0) {
      const orderNumbers = await db.execute<{ orderNumber: number }>(sql`
        SELECT DISTINCT o.order_number AS "orderNumber"
          FROM order_items oi
          JOIN orders o ON o.id = oi.order_id
         WHERE oi.variant_id = ${input.id} AND o.status = 'activa'
         ORDER BY 1`);

      const list = orderNumbers.map((o) => `#${o.orderNumber}`).join(", ");

      throw domainError("VARIANT_HAS_RESERVATIONS", {
        message: list
          ? `Ese color tiene ${current.reservedStock} ${current.reservedStock === 1 ? "unidad reservada" : "unidades reservadas"} en ${orderNumbers.length === 1 ? "la orden" : "las órdenes"} ${list}. Resolvelas antes de sacarlo.`
          : undefined,
        orders: orderNumbers.map((o) => o.orderNumber),
      });
    }

    // Con órdenes o carritos se desactiva en vez de borrar (RN-11).
    if (current.orders > 0 || current.carts > 0) {
      await db
        .update(productVariants)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(productVariants.id, input.id));

      revalidateProducts();
      return {
        id: input.id,
        result: "desactivado" as const,
        orders: current.orders,
        carts: current.carts,
      };
    }

    // Antes del DELETE: la cascada borra `variant_images`, la única referencia
    // a los archivos en Storage.
    const files = await variantKeys(input.id);

    const rows = await db
      .delete(productVariants)
      .where(eq(productVariants.id, input.id))
      .returning({ id: productVariants.id });

    if (!rows.length) throw domainError("NOT_FOUND");

    // Después del DELETE y sin fallar hacia afuera: la variante ya se borró.
    if (files.length) await deleteFiles(files);

    revalidateProducts();
    return {
      id: input.id,
      result: "borrado" as const,
      orders: 0,
      carts: 0,
    };
  });

export const reuseImages = action
  .input(imageSourceInput)
  .auth("admin")
  .handler(async ({ input }) => {
    const [current] = await db.execute<{
      productId: string;
      ownImages: number;
      lentTo: number;
    }>(sql`
      SELECT v.product_id AS "productId",
             (SELECT count(*) FROM variant_images i
               WHERE i.variant_id = v.id)::int AS "ownImages",
             (SELECT count(*) FROM product_variants o
               WHERE o.images_source_id = v.id)::int AS "lentTo"
        FROM product_variants v WHERE v.id = ${input.id}`);

    if (!current) throw domainError("NOT_FOUND");

    if (input.sourceId) {
      if (input.sourceId === input.id) {
        throw domainError("VALIDATION", {
          message:
            "Un color no puede reutilizar sus propias fotos. Elegí otro.",
        });
      }

      const [source] = await db.execute<{
        productId: string;
        imagesSourceId: string | null;
      }>(sql`
        SELECT product_id AS "productId", images_source_id AS "imagesSourceId"
          FROM product_variants WHERE id = ${input.sourceId}`);

      if (!source) throw domainError("NOT_FOUND");

      if (source.productId !== current.productId) {
        throw domainError("VALIDATION", {
          message:
            "Solo se pueden reutilizar las fotos de otro color del mismo producto. Actualizá la página y elegí de nuevo.",
        });
      }

      // Un solo salto (TECHNICAL-SPEC §9.5): las consultas lo resuelven con un
      // `coalesce`, y una cadena podría cerrar un ciclo.
      if (source.imagesSourceId) {
        throw domainError("VALIDATION", {
          message:
            "Ese color ya usa las fotos de otro. Elegí el color que las tiene de verdad.",
        });
      }

      if (current.lentTo > 0) {
        throw domainError("VALIDATION", {
          message: `${current.lentTo === 1 ? "Otro color usa" : `${current.lentTo} colores usan`} las fotos de este, así que este no puede usar las de otro. Cambiá primero ${current.lentTo === 1 ? "ese color" : "esos colores"}.`,
        });
      }

      // Con fuente, las propias no se verían nunca y quedarían en Storage.
      if (current.ownImages > 0) {
        throw domainError("VALIDATION", {
          message: `Este color tiene ${current.ownImages === 1 ? "una foto propia" : `${current.ownImages} fotos propias`}. Borrá${current.ownImages === 1 ? "la" : "las"} para poder usar las de otro.`,
        });
      }
    }

    await db
      .update(productVariants)
      .set({ imagesSourceId: input.sourceId, updatedAt: new Date() })
      .where(eq(productVariants.id, input.id));

    revalidateProducts();
    return { id: input.id, sourceId: input.sourceId };
  });

/** También elige la principal: es la que queda en la posición 0. */
export const reorderImages = action
  .input(imageOrderInput)
  .auth("admin")
  .handler(async ({ input }) => {
    await reorderVariantImages(input.variantId, input.ids);
    revalidateProducts();
    return { variantId: input.variantId };
  });

export const deleteImage = action
  .input(imageIdInput)
  .auth("admin")
  .handler(async ({ input }) => {
    await deleteVariantImage(input.id);
    revalidateProducts();
    return { id: input.id };
  });
