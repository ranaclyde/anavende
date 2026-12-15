import { sql } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "vitest";

import { db } from "@/db";
import {
  readPublicSeller,
  readSellerDetails,
  readShopSettings,
  readSiteSettings,
} from "@/modules/settings/queries";
import {
  sellerDetailsInput,
  siteSettingsInput,
} from "@/modules/settings/schemas";
import {
  writeMaintenanceMode,
  writeSellerDetails,
  writeSiteSettings,
} from "@/modules/settings/service";

/**
 * RF-29, §5.9, #246. Escribe de verdad: la fila de configuración que hubiera
 * se guarda entera y se repone al terminar.
 */

const seller = sellerDetailsInput.parse({
  sellerName: "Ana Vende",
  sellerTaxId: "20-12345678-6",
  sellerAddress: "San Martín 100, Viedma",
  dataFiscalUrl: "http://qr.afip.gob.ar/?qr=AbC_123-x",
});

const settings = siteSettingsInput.parse({
  whatsappNumber: "11 5555 5555",
  adminNotificationEmail: "ventas@anavende.com.ar",
  lowStockThreshold: 3,
});

let previous: unknown;

beforeAll(async () => {
  [previous] = await db
    .execute<{ row: unknown }>(
      sql`
    SELECT to_jsonb(s) AS row FROM site_settings s WHERE id = 1`,
    )
    .then((rows) => rows.map((r) => r.row));
});

afterAll(async () => {
  await db.execute(sql`DELETE FROM site_settings WHERE id = 1`);
  if (previous) {
    await db.execute(sql`
      INSERT INTO site_settings
      SELECT * FROM jsonb_populate_record(null::site_settings, ${JSON.stringify(previous)}::jsonb)`);
  }
});

beforeEach(async () => {
  await db.execute(sql`DELETE FROM site_settings WHERE id = 1`);
});

describe("guardar quién vende", () => {
  test("sin fila no la crea: devuelve null", async () => {
    expect(await writeSellerDetails(seller)).toBeNull();
    expect(await readSiteSettings()).toBeNull();
    expect(await readSellerDetails()).toEqual({
      rowExists: false,
      details: {},
    });
  });

  test("con fila, se lee lo que se guardó", async () => {
    await writeSiteSettings(settings);

    expect(await writeSellerDetails(seller)).toEqual(seller);
    expect(await readSellerDetails()).toEqual({
      rowExists: true,
      details: seller,
    });
  });

  test("con fila y sin datos, se lee vacío", async () => {
    await writeSiteSettings(settings);

    expect(await readSellerDetails()).toEqual({ rowExists: true, details: {} });
    expect(await readPublicSeller()).toBeNull();
  });

  test("guardar la configuración no borra quién vende", async () => {
    await writeSiteSettings(settings);
    await writeSellerDetails(seller);

    await writeSiteSettings({ ...settings, lowStockThreshold: 7 });

    expect((await readSellerDetails()).details).toEqual(seller);
  });

  test("guardar quién vende no toca el WhatsApp ni el mantenimiento", async () => {
    await writeSiteSettings(settings);
    await writeMaintenanceMode(true);

    await writeSellerDetails(seller);

    const after = await readSiteSettings();
    expect(after?.whatsappNumber).toBe(settings.whatsappNumber);
    const [row] = await db.execute<{ maintenance: boolean }>(sql`
      SELECT maintenance_mode AS maintenance FROM site_settings WHERE id = 1`);
    expect(row.maintenance).toBe(true);
  });
});

describe("lo que lee la tienda", () => {
  test("la tarjeta tiene los tres datos", async () => {
    await writeSiteSettings(settings);
    await writeSellerDetails(seller);

    expect(await readPublicSeller()).toEqual({
      name: "Ana Vende",
      taxId: "20123456786",
      address: "San Martín 100, Viedma",
    });
  });

  test("el pie recibe el enlace de Data Fiscal", async () => {
    await writeSiteSettings(settings);
    await writeSellerDetails(seller);

    expect((await readShopSettings()).dataFiscalUrl).toBe(
      "http://qr.afip.gob.ar/?qr=AbC_123-x",
    );
  });

  test("sin fila no hay enlace", async () => {
    expect((await readShopSettings()).dataFiscalUrl).toBeNull();
  });
});

describe("la base", () => {
  test("acepta el código de ARCA con las comas del final", async () => {
    await writeSiteSettings(settings);

    await writeSellerDetails({
      ...seller,
      dataFiscalUrl: "http://qr.afip.gob.ar/?qr=Xd2-r7-DRF3a1tsT1Dw3Fw,,",
    });

    expect((await readShopSettings()).dataFiscalUrl).toBe(
      "http://qr.afip.gob.ar/?qr=Xd2-r7-DRF3a1tsT1Dw3Fw,,",
    );
  });

  test("rechaza un CUIT que no son 11 dígitos", async () => {
    await writeSiteSettings(settings);

    await expect(
      db.execute(
        sql`UPDATE site_settings SET seller_tax_id = '123' WHERE id = 1`,
      ),
    ).rejects.toThrow();
  });

  test("rechaza un enlace que no es de Data Fiscal", async () => {
    await writeSiteSettings(settings);

    await expect(
      db.execute(
        sql`UPDATE site_settings SET data_fiscal_url = 'https://evil.com/?qr=x' WHERE id = 1`,
      ),
    ).rejects.toThrow();
  });
});
