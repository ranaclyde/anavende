import { sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vitest";

import { db } from "@/db";
import { EMPTY_FILTERS } from "@/modules/catalog/products/filters";
import { listProducts } from "@/modules/catalog/products/queries";
import { THRESHOLD_HINT } from "@/modules/settings/limits";
import {
  readShopSettings,
  readSiteSettings,
  readLowStockThreshold,
  DEFAULT_LOW_STOCK_THRESHOLD,
} from "@/modules/settings/queries";
import { siteSettingsInput } from "@/modules/settings/schemas";
import { writeSiteSettings } from "@/modules/settings/service";
import { phone } from "@/modules/users/schemas";
import { cleanCatalog, createVariant } from "@/tests/support/catalog";
import { errorReason } from "@/tests/support/errors";

/**
 * RF-20, §5.9, §10.3. No usa `inRolledBackTransaction` a propósito: las
 * funciones de la aplicación abren su propia conexión por el pool y no verían
 * lo escrito en la transacción del test. Escribe de verdad; la fila de
 * configuración que hubiera se guarda y se repone al terminar.
 */

const valid = (input: unknown) => siteSettingsInput.safeParse(input);

const base = {
  whatsappNumber: "11 5555 5555",
  adminNotificationEmail: "ventas@anavende.com.ar",
  lowStockThreshold: 3,
};

type PreviousRow = {
  whatsappNumber: string;
  adminNotificationEmail: string;
  lowStockThreshold: number;
  facebookUrl: string | null;
  instagramUrl: string | null;
  updatedAt: Date;
};

describe("el número de WhatsApp (RF-20)", () => {
  const orderNumber = (v: string) =>
    valid({ ...base, whatsappNumber: v }).data?.whatsappNumber;

  test("se guarda normalizado a +549…, sin espacios", () => {
    expect(orderNumber("11 5555 5555")).toBe("+5491155555555");
  });

  test.each([
    "+54 9 11 5555-5555",
    "(11) 5555-5555",
    "5491155555555",
    "11 5555 5555",
  ])("«%s» termina en la misma fila guardada", (typed) => {
    expect(orderNumber(typed)).toBe("+5491155555555");
  });

  /**
   * Si se separaran, el número del sitio y el del comprador podrían guardarse
   * distinto y nadie lo notaría hasta que un `wa.me` no abriera.
   */
  test("el sitio y el comprador normalizan IGUAL: es la misma implementación", () => {
    expect(phone.safeParse("11 5555 5555").data).toBe(
      orderNumber("11 5555 5555"),
    );
  });

  test.each(["", "1155", "no tengo"])("«%s» se rechaza", (invalid) => {
    expect(valid({ ...base, whatsappNumber: invalid }).success).toBe(false);
  });
});

describe("el email de avisos (RF-20)", () => {
  test("se recorta y se pasa a minúsculas", () => {
    // Si no, cambiar el email por uno «distinto» que es el mismo parece que
    // no se guardó.
    expect(
      valid({ ...base, adminNotificationEmail: "  Ventas@AnaVende.com.ar  " })
        .data?.adminNotificationEmail,
    ).toBe("ventas@anavende.com.ar");
  });

  test.each(["ventas@", ""])("«%s» se rechaza", (invalid) => {
    expect(valid({ ...base, adminNotificationEmail: invalid }).success).toBe(
      false,
    );
  });
});

describe("el umbral de stock bajo (RF-20)", () => {
  const threshold = (v: unknown) => valid({ ...base, lowStockThreshold: v });

  test("1 y 100 entran: son los bordes", () => {
    expect(threshold(1).success).toBe(true);
    expect(threshold(100).success).toBe(true);
  });

  test("0 se rechaza: apagaría el aviso en vez de configurarlo", () => {
    // «Sin stock» ya cubre ese caso, y un cero se leería como «desactivado»
    // sin que ninguna pantalla lo diga.
    expect(threshold(0).success).toBe(false);
  });

  test("101 se rechaza: marcaría casi todo el catálogo", () => {
    expect(threshold(101).success).toBe(false);
  });

  test("3,5 se rechaza: el stock se cuenta en unidades enteras", () => {
    expect(threshold(3.5).success).toBe(false);
  });

  test("el texto «3» se rechaza: el formulario convierte, el esquema no adivina", () => {
    expect(threshold("3").success).toBe(false);
  });

  test("un umbral mal escrito explica la regla, con el MISMO texto del formulario", () => {
    // La misma constante evita que el servidor y la pantalla se contradigan.
    expect(threshold(0).error?.issues[0]?.message).toBe(THRESHOLD_HINT);
    expect(threshold(3.5).error?.issues[0]?.message).toBe(THRESHOLD_HINT);
  });
});

describe("las redes sociales (2026-10-20)", () => {
  const instagram = (v: string) => valid({ ...base, instagramUrl: v });
  const facebook = (v: string) => valid({ ...base, facebookUrl: v });

  test("son opcionales: sin ellas, o vacías, quedan en null", () => {
    expect(valid(base).data?.instagramUrl).toBeNull();
    expect(instagram("   ").data?.instagramUrl).toBeNull();
    expect(facebook("").data?.facebookUrl).toBeNull();
  });

  test.each([
    "anavende",
    "@anavende",
    "instagram.com/anavende",
    "www.instagram.com/anavende/",
    "https://www.instagram.com/anavende?igsh=MXd6Z2t4",
    "http://instagram.com/anavende",
  ])("«%s» termina en el mismo enlace guardado", (typed) => {
    expect(instagram(typed).data?.instagramUrl).toBe(
      "https://www.instagram.com/anavende",
    );
  });

  test.each([
    "anavende",
    "facebook.com/anavende",
    "https://m.facebook.com/anavende/?mibextid=ZbWKwL",
    "fb.com/anavende",
  ])("Facebook: «%s» termina en el mismo enlace guardado", (typed) => {
    expect(facebook(typed).data?.facebookUrl).toBe(
      "https://www.facebook.com/anavende",
    );
  });

  test("un perfil de Facebook sin usuario conserva su `?id=`", () => {
    expect(
      facebook("https://www.facebook.com/profile.php?id=1000123&sk=about").data
        ?.facebookUrl,
    ).toBe("https://www.facebook.com/profile.php?id=1000123");
  });

  /**
   * El pie lo muestra con el logo de la red: un enlace a otro sitio detrás de
   * ese logo es justo lo que no puede pasar.
   */
  test.each([
    "anavende.com.ar",
    "https://evil.com/instagram.com",
    "https://instagram.com@evil.com/anavende",
    "https://facebook.com/anavende",
    "instagram.com",
    "instagram.com/",
  ])("Instagram: «%s» se rechaza", (invalid) => {
    const r = instagram(invalid);
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toMatch(
      /no es de un perfil de Instagram/,
    );
  });
});

describe("guardar y leer (§5.9)", () => {
  let previous: PreviousRow | undefined;

  beforeAll(async () => {
    [previous] = await db.execute<PreviousRow>(sql`
      SELECT whatsapp_number          AS "whatsappNumber",
             admin_notification_email AS "adminNotificationEmail",
             low_stock_threshold      AS "lowStockThreshold",
             facebook_url             AS "facebookUrl",
             instagram_url            AS "instagramUrl",
             updated_at               AS "updatedAt"
        FROM site_settings WHERE id = 1`);
  });

  afterEach(cleanCatalog);

  afterAll(async () => {
    await db.execute(sql`DELETE FROM site_settings WHERE id = 1`);
    if (previous) {
      await db.execute(sql`
        INSERT INTO site_settings (id, whatsapp_number, admin_notification_email,
                                   low_stock_threshold, facebook_url,
                                   instagram_url, updated_at)
        VALUES (1, ${previous.whatsappNumber}, ${previous.adminNotificationEmail},
                ${previous.lowStockThreshold}, ${previous.facebookUrl},
                ${previous.instagramUrl}, ${previous.updatedAt})`);
    }
  });

  async function withoutRow() {
    await db.execute(sql`DELETE FROM site_settings WHERE id = 1`);
  }

  test("sin fila se lee «todavía no se guardó», no valores vacíos", async () => {
    await withoutRow();
    expect(await readSiteSettings()).toBeNull();
  });

  test(`sin fila el umbral es el del código (${DEFAULT_LOW_STOCK_THRESHOLD}) y el listado no se cae`, async () => {
    await withoutRow();
    expect(await readLowStockThreshold()).toBe(DEFAULT_LOW_STOCK_THRESHOLD);
  });

  /**
   * Por esto es un UPSERT: con un UPDATE la pantalla diría «se guardó» sobre
   * una tabla vacía.
   */
  test("la PRIMERA vez CREA la fila", async () => {
    await withoutRow();

    const first = await writeSiteSettings(
      valid({ ...base, whatsappNumber: "11 5555 5555" }).data!,
    );

    expect(first.whatsappNumber).toBe("+5491155555555");
    expect(first.lowStockThreshold).toBe(3);

    expect((await readSiteSettings())?.whatsappNumber).toBe(
      first.whatsappNumber,
    );

    const [{ n }] = await db.execute<{ n: number }>(
      sql`SELECT count(*)::int AS n FROM site_settings`,
    );
    expect(n).toBe(1);
  });

  test("la SEGUNDA vez pisa la primera, y `updated_at` avanza", async () => {
    await withoutRow();
    await writeSiteSettings(valid(base).data!);

    const [before] = await db.execute<{ updatedAt: Date }>(
      sql`SELECT updated_at AS "updatedAt" FROM site_settings WHERE id = 1`,
    );

    const second = await writeSiteSettings(
      valid({
        whatsappNumber: "3512223344",
        adminNotificationEmail: "avisos@anavende.com.ar",
        lowStockThreshold: 7,
      }).data!,
    );

    const [after] = await db.execute<{ updatedAt: Date; n: number }>(sql`
      SELECT updated_at AS "updatedAt",
             (SELECT count(*)::int FROM site_settings) AS n
        FROM site_settings WHERE id = 1`);

    expect(after.n).toBe(1);
    expect(second.lowStockThreshold).toBe(7);

    // El DEFAULT de `updated_at` solo corre al INSERTAR: al pisar hay que
    // escribirlo a mano.
    expect(new Date(after.updatedAt).getTime()).toBeGreaterThan(
      new Date(before.updatedAt).getTime(),
    );
  });

  test("las redes se guardan, se leen y el pie las recibe; vaciarlas las borra", async () => {
    await withoutRow();
    expect((await readShopSettings()).socialLinks).toEqual({
      facebook: null,
      instagram: null,
    });

    const saved = await writeSiteSettings(
      valid({ ...base, instagramUrl: "@anavende", facebookUrl: "" }).data!,
    );
    expect(saved.instagramUrl).toBe("https://www.instagram.com/anavende");
    expect(saved.facebookUrl).toBeNull();
    expect((await readShopSettings()).socialLinks).toEqual({
      facebook: null,
      instagram: "https://www.instagram.com/anavende",
    });

    await writeSiteSettings(valid({ ...base, instagramUrl: "" }).data!);
    expect((await readSiteSettings())?.instagramUrl).toBeNull();
  });

  test("las escenas por fecha: permitidas sin fila, se apagan de a una y guardar sin nombrarlas no las apaga (F9.5)", async () => {
    await withoutRow();
    expect((await readShopSettings()).scenes).toEqual({
      pascua: true,
      halloween: true,
      navidad: true,
    });

    const saved = await writeSiteSettings(
      valid({ ...base, halloweenScene: false }).data!,
    );
    expect(saved.halloweenScene).toBe(false);
    expect(saved.christmasScene).toBe(true);
    expect((await readShopSettings()).scenes).toEqual({
      pascua: true,
      halloween: false,
      navidad: true,
    });

    // Un envío que no las nombra no apaga ninguna: el esquema las da por
    // prendidas. Apagar una tiene que ser a propósito.
    await writeSiteSettings(valid(base).data!);
    expect((await readShopSettings()).scenes).toEqual({
      pascua: true,
      halloween: true,
      navidad: true,
    });
  });

  test("una segunda fila la rechaza el CHECK `singleton`, no el código", async () => {
    await withoutRow();
    await writeSiteSettings(valid(base).data!);

    let error: unknown;
    try {
      await db.execute(sql`
        INSERT INTO site_settings (id, whatsapp_number, admin_notification_email)
        VALUES (2, '+5491155555555', 'x@y.com')`);
    } catch (e) {
      error = e;
    }

    expect(error, "la segunda fila entró, y no debía").toBeDefined();
    expect(errorReason(error)).toMatch(/singleton/i);
  });
});

describe("el umbral guardado es el que usa el listado (§10.3)", () => {
  let previous: PreviousRow | undefined;

  beforeAll(async () => {
    [previous] = await db.execute<PreviousRow>(sql`
      SELECT whatsapp_number          AS "whatsappNumber",
             admin_notification_email AS "adminNotificationEmail",
             low_stock_threshold      AS "lowStockThreshold",
             facebook_url             AS "facebookUrl",
             instagram_url            AS "instagramUrl",
             updated_at               AS "updatedAt"
        FROM site_settings WHERE id = 1`);
  });

  afterEach(cleanCatalog);

  afterAll(async () => {
    await db.execute(sql`DELETE FROM site_settings WHERE id = 1`);
    if (previous) {
      await db.execute(sql`
        INSERT INTO site_settings (id, whatsapp_number, admin_notification_email,
                                   low_stock_threshold, facebook_url,
                                   instagram_url, updated_at)
        VALUES (1, ${previous.whatsappNumber}, ${previous.adminNotificationEmail},
                ${previous.lowStockThreshold}, ${previous.facebookUrl},
                ${previous.instagramUrl}, ${previous.updatedAt})`);
    }
  });

  /**
   * Cinco disponibles es el borde que el umbral mueve: con un solo lado no se
   * distingue «usa el umbral» de «siempre dice que sí».
   */
  test("con umbral 5 entra en «Para reponer»; con 4 sale", async () => {
    const { productId } = await createVariant({ total: 5 });

    const toRestock = async () => {
      const { products } = await listProducts(
        { ...EMPTY_FILTERS, stock: "reponer" },
        await readLowStockThreshold(),
      );
      return products.some((f) => f.id === productId);
    };

    await writeSiteSettings(valid({ ...base, lowStockThreshold: 5 }).data!);
    expect(await readLowStockThreshold()).toBe(5);
    expect(await toRestock()).toBe(true);

    await writeSiteSettings(valid({ ...base, lowStockThreshold: 4 }).data!);
    expect(await toRestock()).toBe(false);
  });
});
