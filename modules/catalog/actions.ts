"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db";
import { brands, categories, colors } from "@/db/schema/catalog";
import { action } from "@/lib/action";
import { domainError } from "@/lib/errors";
import { slugify } from "@/lib/slug";
import { deleteFiles, logoKeys, removeLogo } from "@/modules/media/upload";
import {
  categoryFeaturedInput,
  itemStatusInput,
  idInput,
  createCategoryInput,
  createColorInput,
  createBrandInput,
  editCategoryInput,
  editColorInput,
  editBrandInput,
  itemRefInput,
  type ItemType,
} from "@/modules/catalog/schemas";
import { saveRelations } from "@/modules/catalog/related-categories";

// Desactivar exige que ningún producto activo use el ítem (RN-11b): eso deja
// a `products.is_active` como única verdad sobre la visibilidad, y las
// consultas públicas no miran el estado de la marca ni de la categoría.

const TABLES = { marca: brands, categoria: categories, color: colors } as const;

const NOUNS: Record<
  ItemType,
  { singular: string; withArticle: string; pronoun: string }
> = {
  marca: { singular: "marca", withArticle: "la marca", pronoun: "la" },
  categoria: {
    singular: "categoría",
    withArticle: "la categoría",
    pronoun: "la",
  },
  color: { singular: "color", withArticle: "el color", pronoun: "lo" },
};

async function countUsage(kind: ItemType, id: string) {
  const condition =
    kind === "marca"
      ? sql`SELECT is_active FROM products WHERE brand_id = ${id}`
      : kind === "categoria"
        ? sql`SELECT is_active FROM products WHERE category_id = ${id}`
        : // Activo = una variante activa de este color (primero o segundo)
          // en un producto activo (RN-11b).
          sql`SELECT bool_or(v.is_active AND p.is_active) AS is_active
                FROM product_variants v
                JOIN products p ON p.id = v.product_id
               WHERE ${id} IN (v.color_id, v.secondary_color_id)
               GROUP BY p.id`;

  const [row] = await db.execute<{ activeCount: number; total: number }>(sql`
    SELECT count(*) FILTER (WHERE is_active)::int AS "activeCount",
           count(*)::int AS total
      FROM (${condition}) AS usos
  `);

  return row ?? { activeCount: 0, total: 0 };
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

function throwIfDuplicate(e: unknown, kind: ItemType): never {
  if (isDuplicate(e)) {
    throw domainError("VALIDATION", {
      message: `Ya existe ${kind === "color" ? "un" : "una"} ${NOUNS[kind].singular} con ese nombre.`,
      // La misma forma que arma el envoltorio, para que salga bajo el campo.
      fields: {
        properties: { name: { errors: ["Ese nombre ya está usado."] } },
      },
    });
  }
  throw e;
}

function revalidateCatalog() {
  revalidatePath("/admin/catalogo", "layout");
}

export const createBrand = action
  .input(createBrandInput)
  .auth("admin")
  .handler(async ({ input }) => {
    try {
      const [row] = await db
        .insert(brands)
        .values({ name: input.name, slug: slugify(input.name) })
        .returning({ id: brands.id });
      revalidateCatalog();
      return { id: row.id };
    } catch (e) {
      throwIfDuplicate(e, "marca");
    }
  });

export const createCategory = action
  .input(createCategoryInput)
  .auth("admin")
  .handler(async ({ input }) => {
    try {
      const id = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(categories)
          .values({
            name: input.name,
            slug: slugify(input.name),
            isFeatured: input.isFeatured,
            description: input.description ?? null,
          })
          .returning({ id: categories.id });
        if (input.related) {
          await saveRelations(tx, row.id, input.related);
        }
        return row.id;
      });
      revalidateCatalog();
      return { id };
    } catch (e) {
      throwIfDuplicate(e, "categoria");
    }
  });

export const createColor = action
  .input(createColorInput)
  .auth("admin")
  .handler(async ({ input }) => {
    try {
      const [row] = await db
        .insert(colors)
        .values({
          name: input.name,
          slug: slugify(input.name),
          hexCode: input.hexCode,
        })
        .returning({ id: colors.id });
      revalidateCatalog();
      return { id: row.id };
    } catch (e) {
      throwIfDuplicate(e, "color");
    }
  });

// El slug no se toca al renombrar: rompería enlaces ya compartidos.

export const editBrand = action
  .input(editBrandInput)
  .auth("admin")
  .handler(async ({ input }) => {
    try {
      const rows = await db
        .update(brands)
        .set({ name: input.name, updatedAt: new Date() })
        .where(eq(brands.id, input.id))
        .returning({ id: brands.id });
      if (!rows.length) throw domainError("NOT_FOUND");
      revalidateCatalog();
      return { id: input.id };
    } catch (e) {
      throwIfDuplicate(e, "marca");
    }
  });

export const editCategory = action
  .input(editCategoryInput)
  .auth("admin")
  .handler(async ({ input }) => {
    try {
      await db.transaction(async (tx) => {
        const rows = await tx
          .update(categories)
          .set({
            name: input.name,
            isFeatured: input.isFeatured,
            ...(input.description !== undefined
              ? { description: input.description }
              : {}),
            updatedAt: new Date(),
          })
          .where(eq(categories.id, input.id))
          .returning({ id: categories.id });
        if (!rows.length) throw domainError("NOT_FOUND");
        if (input.related) {
          await saveRelations(tx, input.id, input.related);
        }
      });
      revalidateCatalog();
      return { id: input.id };
    } catch (e) {
      throwIfDuplicate(e, "categoria");
    }
  });

export const editColor = action
  .input(editColorInput)
  .auth("admin")
  .handler(async ({ input }) => {
    try {
      const rows = await db
        .update(colors)
        .set({ name: input.name, hexCode: input.hexCode })
        .where(eq(colors.id, input.id))
        .returning({ id: colors.id });
      if (!rows.length) throw domainError("NOT_FOUND");
      revalidateCatalog();
      return { id: input.id };
    } catch (e) {
      throwIfDuplicate(e, "color");
    }
  });

export const setItemActive = action
  .input(itemStatusInput)
  .auth("admin")
  .handler(async ({ input }) => {
    const { kind, id, isActive } = input;

    if (!isActive) {
      const { activeCount } = await countUsage(kind, id);
      if (activeCount > 0) {
        throw domainError("ENTITY_IN_USE", {
          message:
            activeCount === 1
              ? `No se puede desactivar ${NOUNS[kind].withArticle}: hay 1 producto activo que ${NOUNS[kind].pronoun} usa. Desactivá ese producto primero.`
              : `No se puede desactivar ${NOUNS[kind].withArticle}: hay ${activeCount} productos activos que ${NOUNS[kind].pronoun} usan. Desactivalos primero.`,
          activeCount,
        });
      }
    }

    const table = TABLES[kind];
    const rows = await db
      .update(table)
      .set({ isActive: isActive })
      .where(eq(table.id, id))
      .returning({ id: table.id });

    if (!rows.length) throw domainError("NOT_FOUND");

    revalidateCatalog();
    return { id, isActive };
  });

// Destacar no se rechaza nunca, ni sobre una inactiva: no publica nada. Sin
// tope a propósito.

export const setCategoryFeatured = action
  .input(categoryFeaturedInput)
  .auth("admin")
  .handler(async ({ input }) => {
    const rows = await db
      .update(categories)
      .set({ isFeatured: input.isFeatured, updatedAt: new Date() })
      .where(eq(categories.id, input.id))
      .returning({ id: categories.id });

    if (!rows.length) throw domainError("NOT_FOUND");

    revalidateCatalog();
    return { id: input.id, isFeatured: input.isFeatured };
  });

// Subir el logo va por `POST /api/admin/upload`: una Server Action pasaría el
// archivo a base64 (TECHNICAL-SPEC §9.1). Quitarlo sí va acá.

export const removeBrandLogo = action
  .input(idInput)
  .auth("admin")
  .handler(async ({ input }) => {
    await removeLogo("marca", input.id);
    revalidateCatalog();
    return { id: input.id };
  });

export const removeCategoryImage = action
  .input(idInput)
  .auth("admin")
  .handler(async ({ input }) => {
    await removeLogo("categoria", input.id);
    revalidateCatalog();
    return { id: input.id };
  });

export const deleteItem = action
  .input(itemRefInput)
  .auth("admin")
  .handler(async ({ input }) => {
    const { kind, id } = input;
    const { total, activeCount } = await countUsage(kind, id);

    if (total > 0) {
      throw domainError("ENTITY_IN_USE", {
        message:
          total === 1
            ? `No se puede borrar ${NOUNS[kind].withArticle}: hay 1 producto que ${NOUNS[kind].pronoun} usa.`
            : `No se puede borrar ${NOUNS[kind].withArticle}: hay ${total} productos que ${NOUNS[kind].pronoun} usan.`,
        total,
        // La vista ofrece desactivar solo si no hay activos (RN-11b).
        activeCount,
      });
    }

    // Antes del DELETE: la fila es la única referencia a los archivos.
    const files = kind === "color" ? [] : await logoKeys(kind, id);

    const table = TABLES[kind];
    const rows = await db
      .delete(table)
      .where(eq(table.id, id))
      .returning({ id: table.id });

    if (!rows.length) throw domainError("NOT_FOUND");

    // Después del DELETE y sin fallar hacia afuera: el ítem ya se borró.
    if (files.length) await deleteFiles(files);

    revalidateCatalog();
    return { id };
  });
