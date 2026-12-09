import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, afterEach, describe, expect, test, vi } from "vitest";

import { db } from "@/db";
import { createServiceClient } from "@/lib/supabase/service";
import { jpeg } from "@/tests/support/images";

/**
 * Lo que se trae de Google al darse de alta: la foto y el nombre y el
 * apellido por separado. Solo se reemplaza `fetch` para Google: Storage y
 * GoTrue son los de verdad, porque lo que puede salir mal es que la foto no
 * quede guardada o que la anotación quede colgada en la cuenta.
 */

vi.mock("@sentry/nextjs", () => ({ captureException: () => undefined }));

const {
  storeGoogleProfile,
  isGooglePhoto,
  importGooglePhoto,
  readFromGoogle,
  resolveName,
  createGoogleProfile,
} = await import("@/modules/users/google-profile");
const { removeAvatar } = await import("@/modules/media/upload");

const PHOTO_URL = "https://lh3.googleusercontent.com/a/ACg8ocFoto=s100";
const realFetch = globalThis.fetch;

/** Responde por Google; lo demás pasa al `fetch` de verdad. */
function google(respond: (url: string) => Response | Promise<Response>) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (!/googleapis\.com|googleusercontent\.com/.test(url)) {
        return realFetch(input, init);
      }
      const response = await respond(url);
      Object.defineProperty(response, "url", { value: url });
      return response;
    }),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const created: string[] = [];

afterAll(async () => {
  for (const id of created.splice(0)) {
    await createServiceClient().auth.admin.deleteUser(id);
  }
});

/**
 * Una cuenta creada por la API de GoTrue, con su perfil: la foto se anota en
 * `app_metadata`, y GoTrue no carga las cuentas que `createCustomer` inserta a
 * mano en `auth.users`.
 */
async function createAccount(): Promise<{ userId: string }> {
  const { data, error } = await createServiceClient().auth.admin.createUser({
    email: `google-${randomUUID().slice(0, 8)}@ejemplo.test`,
    email_confirm: true,
  });
  if (error) throw error;
  const userId = data.user.id;
  created.push(userId);
  await db.execute(sql`
    INSERT INTO user_profiles (id, first_name, last_name, email, phone)
    VALUES (${userId}, 'Compradora', 'Google', ${data.user.email}, '+5492920000000')`);
  return { userId };
}

describe("isGooglePhoto", () => {
  test.each([
    [PHOTO_URL, true],
    ["https://googleusercontent.com/x", true],
    ["http://lh3.googleusercontent.com/a/x", false],
    ["https://googleusercontent.com.otro.net/x", false],
    ["https://otro.net/googleusercontent.com", false],
    ["no es una dirección", false],
  ])("%s → %s", (url, expected) => {
    expect(isGooglePhoto(url)).toBe(expected);
  });
});

describe("readFromGoogle", () => {
  const people = (body: unknown, status = 200) =>
    google(() => Response.json(body, { status }));

  test("la foto elegida, pedida en 512px, y el nombre y el apellido por separado", async () => {
    people({
      names: [
        {
          givenName: "Juan Pablo",
          familyName: "Pérez",
          metadata: { primary: true },
        },
      ],
      photos: [{ url: PHOTO_URL, metadata: { primary: true } }],
    });
    expect(await readFromGoogle("token")).toEqual({
      photo: "https://lh3.googleusercontent.com/a/ACg8ocFoto=s512-c",
      name: "Juan Pablo",
      lastName: "Pérez",
    });
  });

  test("toma el nombre principal, no el primero", async () => {
    people({
      names: [
        { givenName: "Viejo", familyName: "Nombre" },
        {
          givenName: "María",
          familyName: "Gómez",
          metadata: { primary: true },
        },
      ],
    });
    expect(await readFromGoogle("token")).toMatchObject({
      name: "María",
      lastName: "Gómez",
    });
  });

  test("sin apellido, solo el nombre, y sin espacios de más", async () => {
    people({ names: [{ givenName: "  Ana  ", metadata: { primary: true } }] });
    expect(await readFromGoogle("token")).toEqual({
      photo: null,
      name: "Ana",
      lastName: null,
    });
  });

  test("la inicial que inventa Google no cuenta como foto", async () => {
    people({
      photos: [{ url: PHOTO_URL, default: true, metadata: { primary: true } }],
    });
    expect((await readFromGoogle("token")).photo).toBeNull();
  });

  test("sin fotos ni nombres, nada", async () => {
    people({});
    expect(await readFromGoogle("token")).toEqual({
      photo: null,
      name: null,
      lastName: null,
    });
  });

  test("una dirección fuera de Google se descarta", async () => {
    people({
      photos: [
        { url: "https://otro.net/foto.jpg", metadata: { primary: true } },
      ],
    });
    expect((await readFromGoogle("token")).photo).toBeNull();
  });

  test("con la API de People apagada (403), nada", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    people({}, 403);
    expect(await readFromGoogle("token")).toEqual({
      photo: null,
      name: null,
      lastName: null,
    });
  });
});

describe("resolveName", () => {
  test("lo que da People, tal cual", () => {
    expect(
      resolveName(
        { name: "Juan Pablo", lastName: "Pérez" },
        "Juan Pablo Pérez",
        "jp@ejemplo.test",
      ),
    ).toEqual({ firstName: "Juan Pablo", lastName: "Pérez" });
  });

  test("sin People, parte el nombre completo en el primer espacio", () => {
    expect(resolveName(null, "Juan Pablo Pérez", "jp@ejemplo.test")).toEqual({
      firstName: "Juan",
      lastName: "Pablo Pérez",
    });
  });

  test("People con el nombre y sin apellido", () => {
    expect(
      resolveName({ name: "Ana", lastName: null }, null, "ana@ejemplo.test"),
    ).toEqual({ firstName: "Ana", lastName: "" });
  });

  test("sin nada, lo que está antes de la @, y el apellido vacío", () => {
    expect(resolveName(null, "  ", "ana.ruiz@ejemplo.test")).toEqual({
      firstName: "ana.ruiz",
      lastName: "",
    });
  });
});

describe("createGoogleProfile", () => {
  /** Como la deja GoTrue al volver de Google: identidad sin perfil. */
  async function createIdentity() {
    const email = `google-${randomUUID().slice(0, 8)}@ejemplo.test`;
    const { data, error } = await createServiceClient().auth.admin.createUser({
      email,
      email_confirm: true,
    });
    if (error) throw error;
    created.push(data.user.id);
    return { id: data.user.id, email };
  }

  async function profileOf(id: string) {
    const [row] = await db.execute<{
      first_name: string;
      last_name: string;
      phone: string | null;
      role: string;
    }>(sql`
      SELECT first_name, last_name, phone, role
      FROM user_profiles WHERE id = ${id}`);
    return row;
  }

  test("crea el perfil con el nombre de Google y sin teléfono", async () => {
    const user = await createIdentity();
    google(() =>
      Response.json({
        names: [
          { givenName: "Ana", familyName: "Ruiz", metadata: { primary: true } },
        ],
      }),
    );
    await storeGoogleProfile(user.id, "token");

    await createGoogleProfile({ ...user, fullName: "Otra Cosa" });

    expect(await profileOf(user.id)).toEqual({
      first_name: "Ana",
      last_name: "Ruiz",
      phone: null,
      role: "customer",
    });
  });

  test("sin datos de People, parte el nombre completo", async () => {
    const user = await createIdentity();
    await createGoogleProfile({ ...user, fullName: "Juan Pablo Pérez" });
    expect(await profileOf(user.id)).toMatchObject({
      first_name: "Juan",
      last_name: "Pablo Pérez",
    });
  });

  test("si el perfil ya existe, no lo toca", async () => {
    const user = await createIdentity();
    await createGoogleProfile({ ...user, fullName: "Juan Pérez" });
    await db.execute(
      sql`UPDATE user_profiles SET phone = '+5492920000000' WHERE id = ${user.id}`,
    );

    await createGoogleProfile({ ...user, fullName: "Otro Nombre" });

    expect(await profileOf(user.id)).toMatchObject({
      first_name: "Juan",
      phone: "+5492920000000",
    });
  });
});

describe("importGooglePhoto", () => {
  async function setAnnotation(userId: string, url: string | null) {
    const { error } = await createServiceClient().auth.admin.updateUserById(
      userId,
      { app_metadata: { foto_de_google: url } },
    );
    if (error) throw error;
  }

  async function readState(userId: string) {
    const [row] = await db.execute<{ key: string | null }>(sql`
      SELECT avatar_key AS key FROM user_profiles WHERE id = ${userId}`);
    const { data } = await createServiceClient().auth.admin.getUserById(userId);
    return {
      key: row.key,
      annotation: data.user?.app_metadata?.foto_de_google ?? null,
    };
  }

  test("baja la foto, la guarda como foto de perfil y borra la anotación", async () => {
    const me = await createAccount();
    await setAnnotation(me.userId, PHOTO_URL);
    const image = await jpeg(512, 512);
    google(() => new Response(new Uint8Array(image)));

    expect(await importGooglePhoto(me.userId)).toBe(true);

    const { key, annotation } = await readState(me.userId);
    expect(key?.startsWith(`usuarios/${me.userId}/`)).toBe(true);
    expect(annotation).toBeNull();

    await removeAvatar(me.userId);
  });

  test("si Google no devuelve una imagen, blobatar, y la anotación se va igual", async () => {
    const me = await createAccount();
    await setAnnotation(me.userId, PHOTO_URL);
    google(() => new Response("<html>no</html>"));

    expect(await importGooglePhoto(me.userId)).toBe(false);
    expect(await readState(me.userId)).toEqual({ key: null, annotation: null });
  });

  test("si Google no contesta, blobatar", async () => {
    const me = await createAccount();
    await setAnnotation(me.userId, PHOTO_URL);
    google(() => new Response(null, { status: 404 }));

    expect(await importGooglePhoto(me.userId)).toBe(false);
    expect(await readState(me.userId)).toEqual({ key: null, annotation: null });
  });

  test("una dirección anotada fuera de Google no se baja", async () => {
    const me = await createAccount();
    await setAnnotation(me.userId, "https://otro.net/foto.jpg");
    const request = vi.fn(realFetch);
    vi.stubGlobal("fetch", request);

    expect(await importGooglePhoto(me.userId)).toBe(false);
    expect(
      request.mock.calls.some(([u]) => String(u).includes("otro.net")),
    ).toBe(false);
    expect(await readState(me.userId)).toEqual({ key: null, annotation: null });
  });

  test("sin anotación no hace nada", async () => {
    const me = await createAccount();
    expect(await importGooglePhoto(me.userId)).toBe(false);
    expect((await readState(me.userId)).key).toBeNull();
  });
});
