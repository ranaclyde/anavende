import "server-only";

import { sql } from "drizzle-orm";
import { cache } from "react";

import { db } from "@/db";
import { ALL_ALLOWED, type AllowedScenes } from "@/lib/scenes";
import { PAGE_SIZE } from "@/modules/catalog/pagination";
import { logoUrlFor } from "@/modules/media/upload";
import type { ActivePromotion } from "@/modules/settings/promotions";
import type { SellerDetails } from "@/modules/settings/schemas";

/**
 * La sesión de Postgres está en UTC: sin esto, de 21 a 24 una promoción que
 * vence hoy ya se daría por vencida.
 */
const TODAY_IN_ARGENTINA = sql`(now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date`;

// La fila de `site_settings` puede no existir: no la escribe ninguna migración
// sino la vendedora, la primera vez que guarda la configuración (§5.9).

/**
 * Repetido a propósito del `DEFAULT` de la columna: la base decide la fila
 * nueva, y esto qué pasa cuando no hay fila. Es también lo que muestra el
 * formulario antes de la primera vez.
 */
export const DEFAULT_LOW_STOCK_THRESHOLD = 3;

export async function readLowStockThreshold(): Promise<number> {
  const [row] = await db.execute<{ threshold: number }>(sql`
    SELECT low_stock_threshold AS threshold FROM site_settings WHERE id = 1
  `);
  return row?.threshold ?? DEFAULT_LOW_STOCK_THRESHOLD;
}

export type SiteSettings = {
  /** Normalizado a `+549…` (`lib/phone.ts`). */
  whatsappNumber: string;
  adminNotificationEmail: string;
  lowStockThreshold: number;
  /** `null` = esa red no se muestra. */
  facebookUrl: string | null;
  instagramUrl: string | null;
  /** Si la escena de cada fecha puede encenderse sola (RF-38). */
  halloweenScene: boolean;
  christmasScene: boolean;
  easterScene: boolean;
};

/**
 * `null`, y no valores de relleno, si nunca se guardó: la pantalla tiene que
 * distinguir un valor elegido de uno por defecto.
 */
export async function readSiteSettings(): Promise<SiteSettings | null> {
  const [row] = await db.execute<SiteSettings>(sql`
    SELECT whatsapp_number           AS "whatsappNumber",
           admin_notification_email  AS "adminNotificationEmail",
           low_stock_threshold       AS "lowStockThreshold",
           facebook_url              AS "facebookUrl",
           instagram_url             AS "instagramUrl",
           halloween_scene           AS "halloweenScene",
           christmas_scene           AS "christmasScene",
           easter_scene              AS "easterScene"
      FROM site_settings
     WHERE id = 1
  `);
  return row ?? null;
}

/**
 * De la base y no de lo que recuerda el proxy, para que la pantalla no diga
 * «abierta» justo después de cerrarla. `null` = no hay fila.
 */
export async function readMaintenanceMode(): Promise<boolean | null> {
  const [row] = await db.execute<{ enabled: boolean }>(sql`
    SELECT maintenance_mode AS enabled FROM site_settings WHERE id = 1
  `);
  return row?.enabled ?? null;
}

/**
 * Ordenados por `sort_order` y después por nombre, por si dos filas comparten
 * número. Es el mismo orden que usa `movePaymentMethod`: si discreparan, la
 * flecha movería el de al lado.
 */
export type AdminPaymentMethod = {
  id: string;
  name: string;
  description: string | null;
  /** Ya resuelta: armarla necesita el adaptador de almacenamiento. */
  logoUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  /** Las vencidas al final. */
  promotions: AdminPromotion[];
};

/**
 * `status` lo calcula la base contra el día de Argentina, como la tienda, para
 * que el panel no diga «vigente» de una que la ficha ya no muestra.
 */
export type AdminPromotion = {
  id: string;
  plan: string | null;
  installments: number;
  surcharge: string;
  startsOn: string;
  endsOn: string | null;
  minAmount: string | null;
  isActive: boolean;
  status: "vigente" | "programada" | "vencida";
};

export async function listPaymentMethods(
  page = 1,
): Promise<{ items: AdminPaymentMethod[]; total: number }> {
  const [rows, [countRow]] = await Promise.all([
    db.execute<
      Omit<AdminPaymentMethod, "logoUrl"> & { logoKey: string | null }
    >(
      sql`
    SELECT id, name, description,
           logo_key   AS "logoKey",
           sort_order AS "sortOrder",
           is_active  AS "isActive",
           -- Las promociones van en la misma ida: son pocas por medio, y una
           -- segunda consulta por página no ahorraría nada (RF-40).
           coalesce((
             SELECT json_agg(json_build_object(
                      'id', pp.id,
                      'plan', pp.plan_name,
                      'installments', pp.installments,
                      'surcharge', pp.surcharge_pct::text,
                      'startsOn', pp.starts_on::text,
                      'endsOn', pp.ends_on::text,
                      'minAmount', pp.min_amount::text,
                      'isActive', pp.is_active,
                      'status', CASE
                        WHEN pp.ends_on < ${TODAY_IN_ARGENTINA} THEN 'vencida'
                        WHEN pp.starts_on > ${TODAY_IN_ARGENTINA} THEN 'programada'
                        ELSE 'vigente' END)
                    ORDER BY coalesce(pp.ends_on < ${TODAY_IN_ARGENTINA}, false),
                             pp.starts_on, pp.installments, pp.id)
               FROM payment_promotions pp
              WHERE pp.payment_method_id = payment_methods.id
           ), '[]'::json) AS promotions
      FROM payment_methods
     -- El id desempata: dos medios con el mismo orden y el mismo nombre
     -- podrían cambiar de página entre dos cargas.
     ORDER BY sort_order, immutable_unaccent(lower(name)), id
     LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`,
    ),
    db.execute<{ total: number }>(
      sql`SELECT count(*)::int AS total FROM payment_methods`,
    ),
  ]);

  return {
    items: rows.map(({ logoKey, ...row }) => ({
      ...row,
      logoUrl: logoUrlFor(logoKey, "thumb"),
    })),
    total: countRow?.total ?? 0,
  };
}

// Lo que lee la tienda va en consultas propias y no en `readSiteSettings()`
// recortada: una pantalla pública no tiene por qué traerse el email interno.

/**
 * `null` mientras no se haya guardado la configuración: quien lo use tiene que
 * no mostrar el botón, porque `wa.me/` sin número parece un sitio roto.
 */
export async function readWhatsappNumber(): Promise<string | null> {
  const [row] = await db.execute<{ whatsappNumber: string }>(sql`
    SELECT whatsapp_number AS "whatsappNumber" FROM site_settings WHERE id = 1
  `);
  return row?.whatsappNumber ?? null;
}

export type SocialLinks = {
  facebook: string | null;
  instagram: string | null;
};

type ShopSettings = {
  socialLinks: SocialLinks;
  scenes: AllowedScenes;
  /** `null` = el pie no muestra Data Fiscal. */
  dataFiscalUrl: string | null;
};

/**
 * Con `cache()` porque el layout y el hero de la home la piden en el mismo
 * pedido. Sin fila, ninguna red y todas las escenas, como el DEFAULT.
 */
export const readShopSettings = cache(async (): Promise<ShopSettings> => {
  const [row] = await db.execute<
    SocialLinks & AllowedScenes & { dataFiscalUrl: string | null }
  >(sql`
      SELECT facebook_url    AS facebook,
             instagram_url   AS instagram,
             halloween_scene AS halloween,
             christmas_scene AS navidad,
             easter_scene    AS pascua,
             data_fiscal_url AS "dataFiscalUrl"
        FROM site_settings WHERE id = 1
    `);
  if (!row) {
    return {
      socialLinks: { facebook: null, instagram: null },
      scenes: ALL_ALLOWED,
      dataFiscalUrl: null,
    };
  }
  return {
    socialLinks: { facebook: row.facebook, instagram: row.instagram },
    scenes: {
      halloween: row.halloween,
      navidad: row.navidad,
      pascua: row.pascua,
    },
    dataFiscalUrl: row.dataFiscalUrl,
  };
});

/**
 * El monto mínimo no se filtra acá: así la consulta es la misma para toda la
 * tienda y va en paralelo con la ficha (`promotionsForPrice` termina).
 * Viene en el orden de los medios de pago, que es el que desempata.
 */
export const readActivePromotions = cache(
  async (): Promise<ActivePromotion[]> => {
    const rows = await db.execute<
      Omit<ActivePromotion, "logoUrl"> & { logoKey: string | null }
    >(sql`
      SELECT pp.id,
             pm.name                 AS "methodName",
             pp.plan_name            AS plan,
             pm.logo_key             AS "logoKey",
             pp.installments         AS installments,
             pp.surcharge_pct::text  AS surcharge,
             pp.min_amount::text     AS "minAmount"
        FROM payment_promotions pp
        JOIN payment_methods pm ON pm.id = pp.payment_method_id
       WHERE pp.is_active AND pm.is_active
         AND pp.starts_on <= ${TODAY_IN_ARGENTINA}
         AND (pp.ends_on IS NULL OR pp.ends_on >= ${TODAY_IN_ARGENTINA})
       ORDER BY pm.sort_order, immutable_unaccent(lower(pm.name)),
                pp.installments, pp.id
    `);
    return rows.map(({ logoKey, ...p }) => ({
      ...p,
      logoUrl: logoUrlFor(logoKey, "thumb"),
    }));
  },
);

type ShopPaymentMethod = {
  id: string;
  name: string;
  logoUrl: string | null;
};

/** Solo los activos: decir que se acepta algo que no, es el peor error. */
export async function listShopPaymentMethods(): Promise<ShopPaymentMethod[]> {
  const rows = await db.execute<{
    id: string;
    name: string;
    logoKey: string | null;
  }>(sql`
    SELECT id, name, logo_key AS "logoKey"
      FROM payment_methods
     WHERE is_active
     ORDER BY sort_order, immutable_unaccent(lower(name))
  `);

  return rows.map((f) => ({
    id: f.id,
    name: f.name,
    logoUrl: logoUrlFor(f.logoKey, "thumb"),
  }));
}

/**
 * `null` mientras no se haya guardado la configuración: entonces el aviso no
 * se manda, porque no hay dirección de respaldo razonable.
 */
export async function readNotificationEmail(): Promise<string | null> {
  const [row] = await db.execute<{ email: string }>(sql`
    SELECT admin_notification_email AS email FROM site_settings WHERE id = 1
  `);
  return row?.email ?? null;
}

type SellerRow = {
  sellerName: string | null;
  sellerTaxId: string | null;
  sellerAddress: string | null;
  dataFiscalUrl: string | null;
};

const readSellerRow = async (): Promise<SellerRow | undefined> => {
  const [row] = await db.execute<SellerRow>(sql`
    SELECT seller_name     AS "sellerName",
           seller_tax_id   AS "sellerTaxId",
           seller_address  AS "sellerAddress",
           data_fiscal_url AS "dataFiscalUrl"
      FROM site_settings
     WHERE id = 1
  `);
  return row;
};

/**
 * Para la solapa de Legales, que distingue «no hay fila» (hay que guardar
 * Configuración primero) de «hay fila sin datos». Las columnas vacías no van.
 */
export async function readSellerDetails(): Promise<{
  rowExists: boolean;
  details: Partial<SellerDetails>;
}> {
  const row = await readSellerRow();
  if (!row) return { rowExists: false, details: {} };

  const details = Object.fromEntries(
    Object.entries(row).filter(([, value]) => value !== null),
  ) as Partial<SellerDetails>;
  return { rowExists: true, details };
}

export type PublicSeller = { name: string; taxId: string; address: string };

/** Lo que muestra el atajo `[quien-vende]`; `null` si falta alguno de los tres. */
export const readPublicSeller = cache(
  async (): Promise<PublicSeller | null> => {
    const row = await readSellerRow();
    if (!row?.sellerName || !row.sellerTaxId || !row.sellerAddress) return null;
    return {
      name: row.sellerName,
      taxId: row.sellerTaxId,
      address: row.sellerAddress,
    };
  },
);
