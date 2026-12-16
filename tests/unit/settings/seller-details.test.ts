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
  readShopSettings,
  readSiteSettings,
} from "@/modules/settings/queries";
import { siteSettingsInput } from "@/modules/settings/schemas";
import {
  writeMaintenanceMode,
  writeSiteSettings,
} from "@/modules/settings/service";

/**
 * RF-20, RF-29, §5.9, #246: quién vende se guarda con la configuración.
 * Escribe de verdad: la fila que hubiera se guarda entera y se repone al
 * terminar.
 */

const empty = siteSettingsInput.parse({
  whatsappNumber: "11 5555 5555",
  adminNotificationEmail: "ventas@anavende.com.ar",
  lowStockThreshold: 3,
});

const settings = siteSettingsInput.parse({
  whatsappNumber: "11 5555 5555",
  adminNotificationEmail: "ventas@anavende.com.ar",
  lowStockThreshold: 3,
  sellerName: "Ana Vende",
  sellerTaxId: "20-12345678-6",
  sellerAddress: "San Martín 100, Viedma",
  dataFiscalUrl: "http://qr.afip.gob.ar/?qr=AbC_123-x",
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

describe("guardar quién vende con la configuración", () => {
  test("la primera vez crea la fila con quién vende", async () => {
    expect(await writeSiteSettings(settings)).toMatchObject({
      sellerName: "Ana Vende",
      sellerTaxId: "20123456786",
      sellerAddress: "San Martín 100, Viedma",
      dataFiscalUrl: "http://qr.afip.gob.ar/?qr=AbC_123-x",
    });
    expect(await readSiteSettings()).toEqual(settings);
  });

  test("sin quién vende, se guarda vacío", async () => {
    await writeSiteSettings(empty);

    expect(await readSiteSettings()).toMatchObject({
      sellerName: null,
      sellerTaxId: null,
      sellerAddress: null,
      dataFiscalUrl: null,
    });
    expect(await readPublicSeller()).toBeNull();
  });

  test("vaciarlo en el formulario lo borra", async () => {
    await writeSiteSettings(settings);

    await writeSiteSettings(empty);

    expect((await readSiteSettings())?.sellerName).toBeNull();
  });

  test("no toca el mantenimiento", async () => {
    await writeSiteSettings(empty);
    await writeMaintenanceMode(true);

    await writeSiteSettings(settings);

    const [row] = await db.execute<{ maintenance: boolean }>(sql`
      SELECT maintenance_mode AS maintenance FROM site_settings WHERE id = 1`);
    expect(row.maintenance).toBe(true);
  });
});

describe("lo que lee la tienda", () => {
  test("la tarjeta tiene los tres datos", async () => {
    await writeSiteSettings(settings);

    expect(await readPublicSeller()).toEqual({
      name: "Ana Vende",
      taxId: "20123456786",
      address: "San Martín 100, Viedma",
    });
  });

  test("el pie recibe el enlace de Data Fiscal", async () => {
    await writeSiteSettings(settings);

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
    await writeSiteSettings({
      ...settings,
      dataFiscalUrl: "http://qr.afip.gob.ar/?qr=Xd2-r7-DRF3a1tsT1Dw3Fw,,",
    });

    expect((await readShopSettings()).dataFiscalUrl).toBe(
      "http://qr.afip.gob.ar/?qr=Xd2-r7-DRF3a1tsT1Dw3Fw,,",
    );
  });

  test("rechaza un CUIT que no son 11 dígitos", async () => {
    await writeSiteSettings(empty);

    await expect(
      db.execute(
        sql`UPDATE site_settings SET seller_tax_id = '123' WHERE id = 1`,
      ),
    ).rejects.toThrow();
  });

  test("rechaza un enlace que no es de Data Fiscal", async () => {
    await writeSiteSettings(empty);

    await expect(
      db.execute(
        sql`UPDATE site_settings SET data_fiscal_url = 'https://evil.com/?qr=x' WHERE id = 1`,
      ),
    ).rejects.toThrow();
  });
});
