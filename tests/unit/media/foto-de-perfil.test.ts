import { sql } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, afterEach, describe, expect, test, vi } from "vitest";

import { db } from "@/db";
import { limpiarCompradores, unComprador } from "@/tests/apoyo/compradores";
import { existe, jpeg } from "@/tests/apoyo/imagenes";

/**
 * La foto de perfil, contra Storage de verdad: un doble no mostraría la foto
 * vieja que queda en el bucket. La ruta (necesita sesión) se prueba en
 * `tests/e2e/foto-de-perfil.spec.ts`.
 */

const sesion = vi.hoisted(() => ({ actual: null as unknown }));
vi.mock("@/lib/session", () => ({
  getSession: async () => sesion.actual,
  // Sin sesión es sin cuenta: lo de una cuenta sin perfil lo prueba
  // `tests/unit/seguridad/accion-sin-perfil.test.ts`.
  getIdentity: async () => null,
}));
vi.mock("@sentry/nextjs", () => ({ captureException: () => undefined }));
vi.mock("next/cache", () => ({ refresh: () => undefined }));
vi.mock("next/navigation", () => ({ redirect: () => undefined }));

const { processImage } = await import("@/modules/media/process");
const { publishAvatar, removeAvatar, avatarUrlFor } =
  await import("@/modules/media/upload");
const { fileKey, AVATAR_SIZES } = await import("@/modules/media/sizes");
const { faceFor } = await import("@/modules/users/avatar");
const { removeMyAvatar } = await import("@/modules/users/actions");

afterEach(() => {
  sesion.actual = null;
});

afterAll(async () => {
  await limpiarCompradores();
});

async function laClave(userId: string): Promise<string | null> {
  const [fila] = await db.execute<{ clave: string | null }>(sql`
    SELECT avatar_key AS clave FROM user_profiles WHERE id = ${userId}`);
  return fila.clave;
}

const archivo = (base: string) => fileKey(base, AVATAR_SIZES[0].suffix);

describe("la conversión", () => {
  test("una foto vertical sale cuadrada, de 256px y en WEBP", async () => {
    const p = await processImage(await jpeg(900, 1200, 90), AVATAR_SIZES);

    expect(p.versions).toHaveLength(1);
    const [v] = p.versions;
    expect(v.body.subarray(0, 4).toString("ascii")).toBe("RIFF");
    expect({ ancho: v.width, alto: v.height }).toEqual({
      ancho: 256,
      alto: 256,
    });
  });

  // Con `withoutEnlargement` una foto chica conserva su proporción y el
  // círculo la deforma.
  test("una foto más chica que 256px también sale cuadrada", async () => {
    const p = await processImage(await jpeg(100, 200, 90), AVATAR_SIZES);
    const meta = await sharp(p.versions[0].body).metadata();
    expect([meta.width, meta.height]).toEqual([256, 256]);
  });

  test("pesa una fracción de una foto de producto", async () => {
    const p = await processImage(await jpeg(3000, 4000, 90), AVATAR_SIZES);
    // Ruido aleatorio: el peor caso para cualquier compresor.
    expect(p.versions[0].bytes).toBeLessThan(60 * 1024);
  });
});

describe("publicar, cambiar y quitar", () => {
  test("se guarda la clave bajo `usuarios/{id}/`, no la URL", async () => {
    const yo = await unComprador();
    const { avatarKey } = await publishAvatar({
      userId: yo.userId,
      file: await jpeg(600, 800),
    });

    expect(avatarKey.startsWith(`usuarios/${yo.userId}/`)).toBe(true);
    expect(await laClave(yo.userId)).toBe(avatarKey);
    expect(await existe(archivo(avatarKey))).toBe(true);

    await removeAvatar(yo.userId);
  });

  test("cambiarla borra el archivo de la anterior", async () => {
    const yo = await unComprador();
    const primera = await publishAvatar({
      userId: yo.userId,
      file: await jpeg(600, 800),
    });
    const segunda = await publishAvatar({
      userId: yo.userId,
      file: await jpeg(600, 800),
    });

    expect(segunda.avatarKey).not.toBe(primera.avatarKey);
    expect(await existe(archivo(primera.avatarKey))).toBe(false);
    expect(await existe(archivo(segunda.avatarKey))).toBe(true);

    await removeAvatar(yo.userId);
  });

  test("quitarla deja la columna en NULL y borra el archivo", async () => {
    const yo = await unComprador();
    const { avatarKey } = await publishAvatar({
      userId: yo.userId,
      file: await jpeg(600, 800),
    });

    await removeAvatar(yo.userId);

    expect(await laClave(yo.userId)).toBeNull();
    expect(await existe(archivo(avatarKey))).toBe(false);
  });

  test("quitar sin foto no hace nada", async () => {
    const yo = await unComprador();
    await expect(removeAvatar(yo.userId)).resolves.toBeUndefined();
  });

  test("un archivo que no es imagen no deja nada", async () => {
    const yo = await unComprador();
    await expect(
      publishAvatar({
        userId: yo.userId,
        file: Buffer.from("<html>no soy una foto</html>"),
      }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    expect(await laClave(yo.userId)).toBeNull();
  });
});

describe("la cara que se muestra", () => {
  test("sin foto, un blobatar que no cambia entre una carga y otra", () => {
    const id = "6f1c2a9e-1b2c-4d5e-8f90-123456789abc";
    const cara = faceFor({ id, avatarKey: null });

    expect(cara.startsWith("data:image/svg+xml")).toBe(true);
    expect(faceFor({ id, avatarKey: null })).toBe(cara);
    // Otro id, otra cara.
    expect(faceFor({ id: id.replace("6f", "7f"), avatarKey: null })).not.toBe(
      cara,
    );
  });

  test("con foto, la URL pública de su única versión", () => {
    const base = "usuarios/x/y";
    expect(faceFor({ id: "x", avatarKey: base })).toBe(avatarUrlFor(base));
    expect(avatarUrlFor(base)).toMatch(/usuarios\/x\/y-avatar\.webp$/);
  });
});

describe("«Quitar foto» desde «Mis datos»", () => {
  function comoSesion(userId: string, bajaPedida: boolean) {
    sesion.actual = {
      identity: { userId, email: "yo@ejemplo.test", emailVerified: true },
      role: "customer",
      profile: {
        id: userId,
        isBanned: false,
        banReason: null,
        closureRequestedAt: bajaPedida ? new Date() : null,
        closedAt: null,
      },
    };
  }

  test("quita la foto de la cuenta de la sesión", async () => {
    const yo = await unComprador();
    await publishAvatar({ userId: yo.userId, file: await jpeg() });
    comoSesion(yo.userId, false);

    expect(await removeMyAvatar({})).toMatchObject({ ok: true });
    expect(await laClave(yo.userId)).toBeNull();
  });

  // Con la baja pedida la cuenta es de solo lectura (RF-34): la foto también.
  test("con la baja pedida no se puede", async () => {
    const yo = await unComprador();
    await publishAvatar({ userId: yo.userId, file: await jpeg() });
    comoSesion(yo.userId, true);

    expect(await removeMyAvatar({})).toMatchObject({
      ok: false,
      code: "ACCOUNT_CLOSURE_PENDING",
    });
    expect(await laClave(yo.userId)).not.toBeNull();

    await removeAvatar(yo.userId);
  });

  test("sin sesión no se puede", async () => {
    expect(await removeMyAvatar({})).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
    });
  });
});
