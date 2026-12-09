import "server-only";

import * as Sentry from "@sentry/nextjs";

import { db } from "@/db";
import { userProfiles } from "@/db/schema";
import { createServiceClient } from "@/lib/supabase/service";
import { publishAvatar } from "@/modules/media/upload";
import { MAX_FILE_SIZE } from "@/modules/media/sizes";

/**
 * La foto y el nombre de Google, solo en el alta. En la vuelta de Google se
 * anotan en `app_metadata` y enseguida se crea el perfil, que baja la foto y
 * borra la anotación (§13.4).
 *
 * Se usa la API de People porque la `picture` del ingreso no distingue la
 * inicial genérica que inventa Google; People la marca `default`. GoTrue no
 * guarda `given_name` ni `family_name`.
 *
 * En `app_metadata` y no en `user_metadata`, que la escribe el propio usuario:
 * podría poner ahí cualquier dirección para que el servidor la baje. Por lo
 * mismo se acepta solo un host de Google.
 */

const PHOTO_KEY = "foto_de_google";
const FIRST_NAME_KEY = "nombre_de_google";
const LAST_NAME_KEY = "apellido_de_google";

const TIMEOUT_MS = 5_000;

type GoogleProfile = {
  photo: string | null;
  name: string | null;
  lastName: string | null;
};

const EMPTY_PROFILE: GoogleProfile = {
  photo: null,
  name: null,
  lastName: null,
};

/** People da 100px y se guarda en 256: se pide en 512 (`=s100` al final). */
function withSize(url: string): string {
  return /=s\d+(-c)?$/.test(url)
    ? url.replace(/=s\d+(-c)?$/, "=s512-c")
    : `${url}=s512-c`;
}

/** Solo fotos servidas por Google, y por HTTPS. */
export function isGooglePhoto(url: string): boolean {
  try {
    const { protocol, hostname } = new URL(url);
    return (
      protocol === "https:" &&
      (hostname === "googleusercontent.com" ||
        hostname.endsWith(".googleusercontent.com"))
    );
  } catch {
    return false;
  }
}

function clean(text: string | undefined): string | null {
  const t = text?.trim().replace(/\s+/g, " ");
  return t ? t : null;
}

type WithMetadata = { metadata?: { primary?: boolean } };

function primary<T extends WithMetadata>(list: T[]): T | undefined {
  return list.find((x) => x.metadata?.primary) ?? list[0];
}

type PeopleResponse = {
  names?: (WithMetadata & { givenName?: string; familyName?: string })[];
  photos?: (WithMetadata & { url?: string; default?: boolean })[];
};

/** Lo que no se pudo saber —o una foto que no eligió— vuelve en `null`. */
export async function readFromGoogle(
  googleToken: string,
): Promise<GoogleProfile> {
  try {
    const response = await fetch(
      "https://people.googleapis.com/v1/people/me?personFields=names,photos",
      {
        headers: { Authorization: `Bearer ${googleToken}` },
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    if (!response.ok) {
      throw new Error(`People respondió ${response.status}`);
    }

    const { names = [], photos = [] } =
      (await response.json()) as PeopleResponse;

    const name = primary(names);
    const photo = primary(photos);
    const chosenPhoto =
      photo?.url && !photo.default && isGooglePhoto(photo.url)
        ? withSize(photo.url)
        : null;

    return {
      photo: chosenPhoto,
      name: clean(name?.givenName),
      lastName: clean(name?.familyName),
    };
  } catch (error) {
    console.error("[datos-de-google] No se pudo leer a la persona.", error);
    return EMPTY_PROFILE;
  }
}

async function store(userId: string, data: GoogleProfile): Promise<void> {
  const { error } = await createServiceClient().auth.admin.updateUserById(
    userId,
    {
      app_metadata: {
        [PHOTO_KEY]: data.photo,
        [FIRST_NAME_KEY]: data.name,
        [LAST_NAME_KEY]: data.lastName,
      },
    },
  );
  if (error) throw error;
}

async function stored(userId: string): Promise<GoogleProfile | null> {
  const { data, error } =
    await createServiceClient().auth.admin.getUserById(userId);
  if (error) return null;
  const app = data.user?.app_metadata ?? {};
  const text = (v: unknown) => (typeof v === "string" && v ? v : null);
  return {
    photo: text(app[PHOTO_KEY]),
    name: text(app[FIRST_NAME_KEY]),
    lastName: text(app[LAST_NAME_KEY]),
  };
}

export async function storeGoogleProfile(
  userId: string,
  googleToken: string,
): Promise<void> {
  const data = await readFromGoogle(googleToken);
  if (!data.photo && !data.name && !data.lastName) return;

  try {
    await store(userId, data);
  } catch (error) {
    Sentry.captureException(error, {
      tags: { capa: "auth-callback", paso: "datos-de-google" },
    });
  }
}

/**
 * Google da los nombres como la persona los cargó, a veces invertidos: por eso
 * se le ponen adelante para revisarlos (§13.4).
 */
export function resolveName(
  stored: { name: string | null; lastName: string | null } | null,
  fullName: string | null,
  email: string,
): { firstName: string; lastName: string } {
  if (stored?.name) {
    return { firstName: stored.name, lastName: stored.lastName ?? "" };
  }

  const [first, ...rest] = (fullName ?? "").trim().split(/\s+/).filter(Boolean);
  if (first) return { firstName: first, lastName: rest.join(" ") };

  return { firstName: email.split("@")[0] ?? email, lastName: "" };
}

/**
 * El perfil de una cuenta nueva de Google, sin teléfono: se pide al comprar.
 * Lanza si no se pudo crear; la foto, en cambio, no frena el alta.
 */
export async function createGoogleProfile(user: {
  id: string;
  email: string;
  fullName: string | null;
}): Promise<void> {
  const name = resolveName(await stored(user.id), user.fullName, user.email);

  const created = await db
    .insert(userProfiles)
    .values({
      id: user.id,
      firstName: name.firstName,
      lastName: name.lastName,
      email: user.email,
      phone: null,
      role: "customer",
    })
    .onConflictDoNothing({ target: userProfiles.id })
    .returning({ id: userProfiles.id });

  if (created.length > 0) await importGooglePhoto(user.id);
}

/**
 * Devuelve si quedó la foto. No lanza nunca: el perfil ya está guardado.
 */
export async function importGooglePhoto(userId: string): Promise<boolean> {
  const data = await stored(userId);
  if (!data || (!data.photo && !data.name && !data.lastName)) return false;

  let saved = false;
  if (data.photo) {
    try {
      if (!isGooglePhoto(data.photo)) {
        throw new Error("La dirección no es de Google.");
      }

      const response = await fetch(data.photo, {
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) {
        throw new Error(`Google respondió ${response.status}`);
      }
      // Si Google redirige, el destino también tiene que ser suyo.
      if (!isGooglePhoto(response.url)) {
        throw new Error("La foto terminó fuera de Google.");
      }

      const file = Buffer.from(await response.arrayBuffer());
      if (file.byteLength > MAX_FILE_SIZE) {
        throw new Error("La foto es demasiado grande.");
      }

      // sharp rechaza lo que no sea una imagen, como en una foto subida.
      await publishAvatar({ userId, file: file });
      saved = true;
    } catch (error) {
      Sentry.captureException(error, {
        tags: { capa: "server-action", paso: "datos-de-google" },
      });
    }
  }

  // Se borran salga como salga: la cuenta ya tiene perfil y no vuelve acá.
  await store(userId, EMPTY_PROFILE).catch((error: unknown) => {
    Sentry.captureException(error, {
      tags: { capa: "server-action", paso: "datos-de-google" },
    });
  });

  return saved;
}
