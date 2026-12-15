"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db";
import { paymentMethods, paymentPromotions } from "@/db/schema/settings";
import { action } from "@/lib/action";
import { domainError } from "@/lib/errors";
import { deleteFiles, logoKeys, removeLogo } from "@/modules/media/upload";
import { forgetMaintenanceSwitch } from "@/modules/settings/maintenance";
import {
  writeMaintenanceMode,
  writeSellerDetails,
  writeSiteSettings,
} from "@/modules/settings/service";
import {
  paymentMethodStatusInput,
  promotionStatusInput,
  siteSettingsInput,
  createPromotionInput,
  editPromotionInput,
  promotionIdInput,
  createPaymentMethodInput,
  editPaymentMethodInput,
  maintenanceModeInput,
  paymentMethodMoveInput,
  paymentMethodIdInput,
  sellerDetailsInput,
} from "@/modules/settings/schemas";

// Sin conteo de uso a propósito: nada apunta a `payment_methods`, así que RN-11
// no les cabe (TECHNICAL-SPEC §5.9).

function revalidateCatalog() {
  revalidatePath("/admin/catalogo", "layout");
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Deja las posiciones en 0, 1, 2… El orden tiene que ser el mismo que el del
 * listado y el de mover: si no, la pantalla muestra uno y el botón mueve otro.
 */
async function renumber(tx: Tx): Promise<void> {
  await tx.execute(sql`
    WITH ordenados AS (
      SELECT id,
             row_number() OVER (
               ORDER BY sort_order, immutable_unaccent(lower(name))
             ) - 1 AS n
        FROM payment_methods
    )
    UPDATE payment_methods p
       SET sort_order = o.n
      FROM ordenados o
     WHERE p.id = o.id AND p.sort_order <> o.n`);
}

export const createPaymentMethod = action
  .input(createPaymentMethodInput)
  .auth("admin")
  .handler(async ({ input }) => {
    const [row] = await db.execute<{ id: string }>(sql`
      INSERT INTO payment_methods (name, description, sort_order)
      -- Al final de la lista. Elegir la posición es una acción aparte, igual
      -- que reordenar las imágenes de una variante (RF-17).
      VALUES (${input.name}, ${input.description},
              (SELECT coalesce(max(sort_order), -1) + 1 FROM payment_methods))
      RETURNING id`);

    revalidateCatalog();
    return { id: row.id };
  });

export const editPaymentMethod = action
  .input(editPaymentMethodInput)
  .auth("admin")
  .handler(async ({ input }) => {
    const rows = await db
      .update(paymentMethods)
      .set({ name: input.name, description: input.description })
      .where(eq(paymentMethods.id, input.id))
      .returning({ id: paymentMethods.id });

    if (!rows.length) throw domainError("NOT_FOUND");

    revalidateCatalog();
    return { id: input.id };
  });

export const setPaymentMethodActive = action
  .input(paymentMethodStatusInput)
  .auth("admin")
  .handler(async ({ input }) => {
    const rows = await db
      .update(paymentMethods)
      .set({ isActive: input.isActive })
      .where(eq(paymentMethods.id, input.id))
      .returning({ id: paymentMethods.id });

    if (!rows.length) throw domainError("NOT_FOUND");

    revalidateCatalog();
    return { id: input.id, isActive: input.isActive };
  });

/**
 * Reescribe todas las posiciones y no solo las dos que cambian: intercambiar
 * dos números repetidos no movería nada.
 *
 * Llegar al borde (dos pestañas abiertas) no es un error: la lista queda igual.
 */
export const movePaymentMethod = action
  .input(paymentMethodMoveInput)
  .auth("admin")
  .handler(async ({ input }) => {
    await db.transaction(async (tx) => {
      const rows = await tx.execute<{ id: string }>(sql`
        SELECT id FROM payment_methods
         ORDER BY sort_order, immutable_unaccent(lower(name))
           FOR UPDATE`);

      const ids = rows.map((f) => f.id);
      const from = ids.indexOf(input.id);
      if (from === -1) throw domainError("NOT_FOUND");

      const to = input.direction === "arriba" ? from - 1 : from + 1;
      if (to < 0 || to >= ids.length) return;

      [ids[from], ids[to]] = [ids[to], ids[from]];

      const orderBy = sql.join(
        ids.map((id, n) => sql`(${id}::uuid, ${n}::int)`),
        sql`, `,
      );

      await tx.execute(sql`
        UPDATE payment_methods p
           SET sort_order = o.n
          FROM (VALUES ${orderBy}) AS o(id, n)
         WHERE p.id = o.id AND p.sort_order <> o.n`);
    });

    revalidateCatalog();
    return { id: input.id };
  });

/** Subirlo va por `POST /api/admin/upload`: una acción lo pasaría a base64. */
export const removePaymentMethodLogo = action
  .input(paymentMethodIdInput)
  .auth("admin")
  .handler(async ({ input }) => {
    await removeLogo("medio-de-pago", input.id);
    revalidateCatalog();
    return { id: input.id };
  });

export const deletePaymentMethod = action
  .input(paymentMethodIdInput)
  .auth("admin")
  .handler(async ({ input }) => {
    // Antes del DELETE: después la fila ya no está y las claves se pierden.
    const files = await logoKeys("medio-de-pago", input.id);

    await db.transaction(async (tx) => {
      const rows = await tx
        .delete(paymentMethods)
        .where(eq(paymentMethods.id, input.id))
        .returning({ id: paymentMethods.id });

      if (!rows.length) throw domainError("NOT_FOUND");

      await renumber(tx);
    });

    // No puede fallar hacia afuera: la fila ya se borró, y un archivo que
    // sobreviva es basura, no un error para la vendedora.
    if (files.length) await deleteFiles(files);

    revalidateCatalog();
    return { id: input.id };
  });

/** La tienda no se revalida: la ficha se arma en cada pedido. */
export const createPromotion = action
  .input(createPromotionInput)
  .auth("admin")
  .handler(async ({ input }) => {
    // INSERT … SELECT: si el medio se borró en otra pestaña, da «no
    // encontrado» y no un error de clave foránea.
    const [row] = await db.execute<{ id: string }>(sql`
      INSERT INTO payment_promotions
             (payment_method_id, plan_name, installments, surcharge_pct,
              starts_on, ends_on, min_amount)
      SELECT id, ${input.plan}, ${input.installments}, ${input.surcharge},
             ${input.startsOn}, ${input.endsOn}, ${input.minAmount}
        FROM payment_methods
       WHERE id = ${input.paymentMethodId}
      RETURNING id`);

    if (!row) throw domainError("NOT_FOUND");

    revalidateCatalog();
    return { id: row.id };
  });

export const editPromotion = action
  .input(editPromotionInput)
  .auth("admin")
  .handler(async ({ input }) => {
    const rows = await db
      .update(paymentPromotions)
      .set({
        planName: input.plan,
        installments: input.installments,
        surchargePct: input.surcharge,
        startsOn: input.startsOn,
        endsOn: input.endsOn,
        minAmount: input.minAmount,
      })
      .where(eq(paymentPromotions.id, input.id))
      .returning({ id: paymentPromotions.id });

    if (!rows.length) throw domainError("NOT_FOUND");

    revalidateCatalog();
    return { id: input.id };
  });

export const setPromotionActive = action
  .input(promotionStatusInput)
  .auth("admin")
  .handler(async ({ input }) => {
    const rows = await db
      .update(paymentPromotions)
      .set({ isActive: input.isActive })
      .where(eq(paymentPromotions.id, input.id))
      .returning({ id: paymentPromotions.id });

    if (!rows.length) throw domainError("NOT_FOUND");

    revalidateCatalog();
    return { id: input.id, isActive: input.isActive };
  });

export const deletePromotion = action
  .input(promotionIdInput)
  .auth("admin")
  .handler(async ({ input }) => {
    const rows = await db
      .delete(paymentPromotions)
      .where(eq(paymentPromotions.id, input.id))
      .returning({ id: paymentPromotions.id });

    if (!rows.length) throw domainError("NOT_FOUND");

    revalidateCatalog();
    return { id: input.id };
  });

export const saveSiteSettings = action
  .input(siteSettingsInput)
  .auth("admin")
  .handler(async ({ input }) => {
    const saved = await writeSiteSettings(input);

    // Todo, a propósito: la leen muchas pantallas, y una lista de rutas acá
    // quedaría vieja el día que se sume una.
    revalidatePath("/", "layout");

    // Lo guardado y no lo enviado: el formulario muestra el número normalizado.
    return saved;
  });

/** En el proxy tarda hasta `CACHE_TTL_MS` en notarse. */
export const setMaintenanceMode = action
  .input(maintenanceModeInput)
  .auth("admin")
  .handler(async ({ input }) => {
    const enabled = await writeMaintenanceMode(input.enabled);

    if (enabled === null) {
      throw domainError("VALIDATION", {
        message:
          "Guardá primero la configuración de arriba: hasta que exista, no hay dónde anotar que la tienda está cerrada.",
      });
    }

    forgetMaintenanceSwitch();
    // El aviso de «solo vos la ves así» está en el layout de la tienda.
    revalidatePath("/", "layout");
    return { enabled };
  });

/** RF-29: la solapa «Quién vende» de Legales. */
export const saveSellerDetails = action
  .input(sellerDetailsInput)
  .auth("admin")
  .handler(async ({ input }) => {
    const saved = await writeSellerDetails(input);

    if (saved === null) {
      throw domainError("VALIDATION", {
        message:
          "Primero guardá Configuración: ahí se crean los datos del sitio.",
      });
    }

    // Las páginas legales y el pie de toda la tienda.
    revalidatePath("/", "layout");
    return saved;
  });
