import { sql } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, afterEach, describe, expect, test, vi } from "vitest";

import { db } from "@/db";
import { cleanCustomers, createCustomer } from "@/tests/support/customers";
import { exists, jpeg } from "@/tests/support/images";

/**
 * La foto de perfil, contra Storage de verdad: un doble no mostraría la foto
 * vieja que queda en el bucket. La ruta (necesita sesión) se prueba en
 * `tests/e2e/foto-de-perfil.spec.ts`.
 */

const session = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@/lib/session", () => ({
  getSession: async () => session.current,
  // Sin sesión es sin cuenta: lo de una cuenta sin perfil lo prueba
  // `tests/unit/security/action-without-profile.test.ts`.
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
  session.current = null;
});

afterAll(async () => {
  await cleanCustomers();
});

async function readAvatarKey(userId: string): Promise<string | null> {
  const [row] = await db.execute<{ key: string | null }>(sql`
    SELECT avatar_key AS key FROM user_profiles WHERE id = ${userId}`);
  return row.key;
}

const file = (base: string) => fileKey(base, AVATAR_SIZES[0].suffix);

describe("la conversión", () => {
  test("una foto vertical sale cuadrada, de 256px y en WEBP", async () => {
    const p = await processImage(await jpeg(900, 1200, 90), AVATAR_SIZES);

    expect(p.versions).toHaveLength(1);
    const [v] = p.versions;
    expect(v.body.subarray(0, 4).toString("ascii")).toBe("RIFF");
    expect({ width: v.width, height: v.height }).toEqual({
      width: 256,
      height: 256,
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
    const me = await createCustomer();
    const { avatarKey } = await publishAvatar({
      userId: me.userId,
      file: await jpeg(600, 800),
    });

    expect(avatarKey.startsWith(`usuarios/${me.userId}/`)).toBe(true);
    expect(await readAvatarKey(me.userId)).toBe(avatarKey);
    expect(await exists(file(avatarKey))).toBe(true);

    await removeAvatar(me.userId);
  });

  test("cambiarla borra el archivo de la anterior", async () => {
    const me = await createCustomer();
    const first = await publishAvatar({
      userId: me.userId,
      file: await jpeg(600, 800),
    });
    const second = await publishAvatar({
      userId: me.userId,
      file: await jpeg(600, 800),
    });

    expect(second.avatarKey).not.toBe(first.avatarKey);
    expect(await exists(file(first.avatarKey))).toBe(false);
    expect(await exists(file(second.avatarKey))).toBe(true);

    await removeAvatar(me.userId);
  });

  test("quitarla deja la columna en NULL y borra el archivo", async () => {
    const me = await createCustomer();
    const { avatarKey } = await publishAvatar({
      userId: me.userId,
      file: await jpeg(600, 800),
    });

    await removeAvatar(me.userId);

    expect(await readAvatarKey(me.userId)).toBeNull();
    expect(await exists(file(avatarKey))).toBe(false);
  });

  test("quitar sin foto no hace nada", async () => {
    const me = await createCustomer();
    await expect(removeAvatar(me.userId)).resolves.toBeUndefined();
  });

  test("un archivo que no es imagen no deja nada", async () => {
    const me = await createCustomer();
    await expect(
      publishAvatar({
        userId: me.userId,
        file: Buffer.from("<html>no soy una foto</html>"),
      }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    expect(await readAvatarKey(me.userId)).toBeNull();
  });
});

describe("la cara que se muestra", () => {
  test("sin foto, un blobatar que no cambia entre una carga y otra", () => {
    const id = "6f1c2a9e-1b2c-4d5e-8f90-123456789abc";
    const face = faceFor({ id, avatarKey: null });

    expect(face.startsWith("data:image/svg+xml")).toBe(true);
    expect(faceFor({ id, avatarKey: null })).toBe(face);
    // Otro id, otra cara.
    expect(faceFor({ id: id.replace("6f", "7f"), avatarKey: null })).not.toBe(
      face,
    );
  });

  test("con foto, la URL pública de su única versión", () => {
    const base = "usuarios/x/y";
    expect(faceFor({ id: "x", avatarKey: base })).toBe(avatarUrlFor(base));
    expect(avatarUrlFor(base)).toMatch(/usuarios\/x\/y-avatar\.webp$/);
  });
});

describe("«Quitar foto» desde «Mis datos»", () => {
  function asSession(userId: string, closureRequested: boolean) {
    session.current = {
      identity: { userId, email: "yo@ejemplo.test", emailVerified: true },
      role: "customer",
      profile: {
        id: userId,
        isBanned: false,
        banReason: null,
        closureRequestedAt: closureRequested ? new Date() : null,
        closedAt: null,
      },
    };
  }

  test("quita la foto de la cuenta de la sesión", async () => {
    const me = await createCustomer();
    await publishAvatar({ userId: me.userId, file: await jpeg() });
    asSession(me.userId, false);

    expect(await removeMyAvatar({})).toMatchObject({ ok: true });
    expect(await readAvatarKey(me.userId)).toBeNull();
  });

  // Con la baja pedida la cuenta es de solo lectura (RF-34): la foto también.
  test("con la baja pedida no se puede", async () => {
    const me = await createCustomer();
    await publishAvatar({ userId: me.userId, file: await jpeg() });
    asSession(me.userId, true);

    expect(await removeMyAvatar({})).toMatchObject({
      ok: false,
      code: "ACCOUNT_CLOSURE_PENDING",
    });
    expect(await readAvatarKey(me.userId)).not.toBeNull();

    await removeAvatar(me.userId);
  });

  test("sin sesión no se puede", async () => {
    expect(await removeMyAvatar({})).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
    });
  });
});
