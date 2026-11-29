import { sql } from "drizzle-orm";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "vitest";

import { db } from "@/db";
import {
  isInMaintenance,
  forgetMaintenanceSwitch,
  isAlwaysAllowed,
  canSeeClosedShop,
} from "@/modules/settings/maintenance";
import { readMaintenanceMode } from "@/modules/settings/queries";
import { siteSettingsInput } from "@/modules/settings/schemas";
import {
  writeMaintenanceMode,
  writeSiteSettings,
} from "@/modules/settings/service";
import { cleanCustomers, createCustomer } from "@/tests/support/customers";

/**
 * Como `settings.test.ts`, escribe de verdad y sin transacción revertida;
 * la fila de configuración que hubiera se guarda y se repone. El proxy entero
 * (el 503, el `Retry-After`) necesita un servidor de Next y se comprueba con
 * `curl`; acá está lo que el proxy decide.
 */

describe("qué rutas pasan con la tienda cerrada", () => {
  test.each([
    "/admin",
    "/admin/configuracion",
    "/ingresar",
    "/recuperar",
    "/recuperar/nueva-contrasena",
    "/completar-perfil",
    "/error",
    "/api/salud",
    "/api/auth/confirmar",
    "/emails/verificacion.html",
    "/marca/logo.png",
    "/mantenimiento",
  ])("«%s» pasa siempre", (route) => {
    expect(isAlwaysAllowed(route)).toBe(true);
  });

  test.each([
    "/",
    "/productos",
    "/productos/teclado-mecanico-k120",
    "/mi-cuenta",
    "/carrito",
  ])("«%s» se cierra", (route) => {
    expect(isAlwaysAllowed(route)).toBe(false);
  });

  /** Con la tienda cerrada nadie tiene para qué crear una cuenta. */
  test("«/registro» y «/registro/verificar» se cierran, aunque son de (auth)", () => {
    expect(isAlwaysAllowed("/registro")).toBe(false);
    expect(isAlwaysAllowed("/registro/verificar")).toBe(false);
  });

  /**
   * Un `startsWith` a secas abriría cualquier ruta que empiece con las mismas
   * letras que una de la lista.
   */
  test("el prefijo es de segmento: «/administrar» y «/apiarios» no pasan", () => {
    expect(isAlwaysAllowed("/administrar")).toBe(false);
    expect(isAlwaysAllowed("/apiarios")).toBe(false);
    expect(isAlwaysAllowed("/marcas")).toBe(false);
  });
});

type PreviousRow = {
  whatsappNumber: string;
  adminNotificationEmail: string;
  lowStockThreshold: number;
  maintenanceMode: boolean;
  updatedAt: Date;
};

describe("el interruptor (§5.9)", () => {
  let preview: PreviousRow | undefined;

  const base = siteSettingsInput.parse({
    whatsappNumber: "11 5555 5555",
    adminNotificationEmail: "ventas@anavende.com.ar",
    lowStockThreshold: 3,
  });

  beforeAll(async () => {
    [preview] = await db.execute<PreviousRow>(sql`
      SELECT whatsapp_number          AS "whatsappNumber",
             admin_notification_email AS "adminNotificationEmail",
             low_stock_threshold      AS "lowStockThreshold",
             maintenance_mode         AS "maintenanceMode",
             updated_at               AS "updatedAt"
        FROM site_settings WHERE id = 1`);
  });

  // Lo recordado vive en el global del proceso: sin olvidarlo, un test leería
  // lo que dejó el anterior y no lo que hay en la base.
  beforeEach(forgetMaintenanceSwitch);

  afterAll(async () => {
    forgetMaintenanceSwitch();
    await db.execute(sql`DELETE FROM site_settings WHERE id = 1`);
    if (preview) {
      await db.execute(sql`
        INSERT INTO site_settings (id, whatsapp_number, admin_notification_email,
                                   low_stock_threshold, maintenance_mode, updated_at)
        VALUES (1, ${preview.whatsappNumber}, ${preview.adminNotificationEmail},
                ${preview.lowStockThreshold}, ${preview.maintenanceMode},
                ${preview.updatedAt})`);
    }
  });

  async function withoutRow() {
    await db.execute(sql`DELETE FROM site_settings WHERE id = 1`);
  }

  test("sin fila la tienda está abierta, y prenderlo no inventa una", async () => {
    await withoutRow();

    expect(await isInMaintenance()).toBe(false);
    expect(await readMaintenanceMode()).toBeNull();

    // `null` es lo que la acción traduce en «guardá primero la configuración».
    expect(await writeMaintenanceMode(true)).toBeNull();

    const [{ n }] = await db.execute<{ n: number }>(
      sql`SELECT count(*)::int AS n FROM site_settings`,
    );
    expect(n).toBe(0);
  });

  test("una configuración recién guardada arranca abierta", async () => {
    await withoutRow();
    await writeSiteSettings(base);

    expect(await readMaintenanceMode()).toBe(false);
    expect(await isInMaintenance()).toBe(false);
  });

  test("cerrar y reabrir llega a lo que lee el proxy", async () => {
    await withoutRow();
    await writeSiteSettings(base);

    expect(await writeMaintenanceMode(true)).toBe(true);
    forgetMaintenanceSwitch();
    expect(await isInMaintenance()).toBe(true);

    expect(await writeMaintenanceMode(false)).toBe(false);
    forgetMaintenanceSwitch();
    expect(await isInMaintenance()).toBe(false);
  });

  /**
   * El UPSERT de la configuración no nombra la columna: si la nombrara,
   * cambiar el WhatsApp con la tienda cerrada la reabriría.
   */
  test("guardar la configuración NO reabre la tienda", async () => {
    await withoutRow();
    await writeSiteSettings(base);
    await writeMaintenanceMode(true);

    await writeSiteSettings({ ...base, lowStockThreshold: 9 });

    expect(await readMaintenanceMode()).toBe(true);
  });

  /**
   * La memoria ahorra una consulta por pedido, y por eso el cambio tarda en
   * notarse en el proxy.
   */
  test("el proxy recuerda el interruptor hasta que se lo olvida", async () => {
    await withoutRow();
    await writeSiteSettings(base);
    await writeMaintenanceMode(true);
    expect(await isInMaintenance()).toBe(true);

    // Por afuera de la acción, como si lo hubiera cambiado otra instancia.
    await db.execute(
      sql`UPDATE site_settings SET maintenance_mode = false WHERE id = 1`,
    );
    expect(await isInMaintenance()).toBe(true);

    forgetMaintenanceSwitch();
    expect(await isInMaintenance()).toBe(false);
  });
});

describe("quién ve la tienda cerrada", () => {
  afterEach(cleanCustomers);

  test("una administradora sí", async () => {
    const { userId } = await createCustomer();
    await db.execute(
      sql`UPDATE user_profiles SET role = 'admin' WHERE id = ${userId}`,
    );

    expect(await canSeeClosedShop(userId)).toBe(true);
  });

  test("un comprador no", async () => {
    const { userId } = await createCustomer();
    expect(await canSeeClosedShop(userId)).toBe(false);
  });

  /** RF-27: bloquear corta todo, también mirar la tienda cerrada. */
  test("una administradora bloqueada no", async () => {
    const { userId } = await createCustomer();
    await db.execute(sql`
      UPDATE user_profiles
         SET role = 'admin', is_banned = true, ban_reason = 'Prueba de F2.7b'
       WHERE id = ${userId}`);

    expect(await canSeeClosedShop(userId)).toBe(false);
  });

  test("una identidad sin perfil no", async () => {
    expect(await canSeeClosedShop("00000000-0000-0000-0000-000000000000")).toBe(
      false,
    );
  });
});
