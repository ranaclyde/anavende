import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { SiteSettings } from "@/modules/settings/queries";

// Fuera de `actions.ts` para que `db:configuracion` corra esta misma sentencia:
// una Server Action no se puede llamar desde un script. Rol, validación y
// revalidación siguen siendo de la acción.

/**
 * UPSERT y no UPDATE: la fila no la crea ninguna migración, y la primera vez
 * que se guarda un UPDATE no tocaría nada y diría «guardado».
 *
 * `updated_at` se pisa a mano porque su DEFAULT solo corre al insertar.
 */
export async function writeSiteSettings(
  input: SiteSettings,
): Promise<SiteSettings> {
  const [row] = await db.execute<SiteSettings>(sql`
    INSERT INTO site_settings
           (id, whatsapp_number, admin_notification_email, low_stock_threshold,
            facebook_url, instagram_url, halloween_scene, christmas_scene,
            easter_scene, seller_name, seller_tax_id, seller_address,
            data_fiscal_url)
    VALUES (1, ${input.whatsappNumber}, ${input.adminNotificationEmail},
            ${input.lowStockThreshold}, ${input.facebookUrl},
            ${input.instagramUrl}, ${input.halloweenScene},
            ${input.christmasScene}, ${input.easterScene},
            ${input.sellerName}, ${input.sellerTaxId}, ${input.sellerAddress},
            ${input.dataFiscalUrl})
    ON CONFLICT (id) DO UPDATE
       SET whatsapp_number          = EXCLUDED.whatsapp_number,
           admin_notification_email = EXCLUDED.admin_notification_email,
           low_stock_threshold      = EXCLUDED.low_stock_threshold,
           facebook_url             = EXCLUDED.facebook_url,
           instagram_url            = EXCLUDED.instagram_url,
           halloween_scene          = EXCLUDED.halloween_scene,
           christmas_scene          = EXCLUDED.christmas_scene,
           easter_scene             = EXCLUDED.easter_scene,
           seller_name              = EXCLUDED.seller_name,
           seller_tax_id            = EXCLUDED.seller_tax_id,
           seller_address           = EXCLUDED.seller_address,
           data_fiscal_url          = EXCLUDED.data_fiscal_url,
           updated_at               = now()
    RETURNING whatsapp_number          AS "whatsappNumber",
              admin_notification_email AS "adminNotificationEmail",
              low_stock_threshold      AS "lowStockThreshold",
              facebook_url             AS "facebookUrl",
              instagram_url            AS "instagramUrl",
              halloween_scene          AS "halloweenScene",
              christmas_scene          AS "christmasScene",
              easter_scene             AS "easterScene",
              seller_name              AS "sellerName",
              seller_tax_id            AS "sellerTaxId",
              seller_address           AS "sellerAddress",
              data_fiscal_url          AS "dataFiscalUrl"`);

  return row;
}

/**
 * UPDATE y no UPSERT: crear la fila desde acá obligaría a inventar un WhatsApp
 * y un email. Sin fila devuelve `null`.
 *
 * El UPSERT de arriba no nombra `maintenance_mode` a propósito: guardar la
 * configuración no puede reabrir la tienda (hay un test).
 */
export async function writeMaintenanceMode(
  enabled: boolean,
): Promise<boolean | null> {
  const [row] = await db.execute<{ enabled: boolean }>(sql`
    UPDATE site_settings
       SET maintenance_mode = ${enabled},
           updated_at       = now()
     WHERE id = 1
    RETURNING maintenance_mode AS enabled`);

  return row?.enabled ?? null;
}
