import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test } from "vitest";

import { db } from "@/db";
import { updateProfile } from "@/modules/users/profile";
import { changePasswordSchema, myProfileSchema } from "@/modules/users/schemas";
import { cleanCustomers, createCustomer } from "@/tests/support/customers";

/**
 * «Mis datos» — RF-07, RF-05. La contraseña no se prueba acá: la guarda
 * GoTrue, y comprobarla metería la red adentro de un test de dominio.
 */

afterEach(cleanCustomers);

async function profile(userId: string) {
  const [row] = await db.execute<{
    firstName: string;
    lastName: string;
    fullName: string;
    phone: string | null;
    email: string;
  }>(sql`
    SELECT first_name AS "firstName",
           last_name  AS "lastName",
           full_name  AS "fullName",
           phone, email
      FROM user_profiles WHERE id = ${userId}`);
  return row;
}

describe("guardar los datos", () => {
  test("cambia nombre, apellido y teléfono, y el nombre para mostrar se rearma solo", async () => {
    const { userId } = await createCustomer();
    const { email } = await profile(userId);

    await updateProfile(userId, {
      firstName: "Ana",
      lastName: "Pérez Gómez",
      phone: "+5493415551234",
    });

    expect(await profile(userId)).toEqual({
      firstName: "Ana",
      lastName: "Pérez Gómez",
      fullName: "Ana Pérez Gómez",
      phone: "+5493415551234",
      email,
    });
  });

  test("toca solo la cuenta de quien guarda", async () => {
    const createCategory = await createCustomer();
    const other = await createCustomer();
    const before = await profile(other.userId);

    await updateProfile(createCategory.userId, {
      firstName: "Ana",
      lastName: "Pérez",
      phone: "+5493415551234",
    });

    expect(await profile(other.userId)).toEqual(before);
  });

  test("sin teléfono en la cuenta (alta con Google), guarda el nombre sin pedirlo", async () => {
    const { userId } = await createCustomer();
    await db.execute(
      sql`UPDATE user_profiles SET phone = NULL WHERE id = ${userId}`,
    );

    await updateProfile(userId, { firstName: "Ruiz", lastName: "Ana" });

    expect(await profile(userId)).toMatchObject({
      firstName: "Ruiz",
      lastName: "Ana",
      phone: null,
    });
  });

  test("con teléfono en la cuenta, no se lo puede borrar", async () => {
    const { userId } = await createCustomer();
    const before = await profile(userId);

    await expect(
      updateProfile(userId, { firstName: "Ana", lastName: "Pérez" }),
    ).rejects.toMatchObject({ code: "VALIDATION" });

    expect(await profile(userId)).toEqual(before);
  });
});

describe("lo que llega del formulario", () => {
  test("el teléfono precargado vuelve igual si no se lo toca", () => {
    // La página lo muestra sin el +549: guardar sin cambiarlo no puede
    // convertirlo en otro número.
    const r = myProfileSchema.parse({
      firstName: "Ana",
      lastName: "Pérez",
      phone: "1155550000",
    });
    expect(r.phone).toBe("+5491155550000");
  });

  test("el teléfono vacío llega como que no está: lo decide la cuenta (RF-05)", () => {
    const r = myProfileSchema.parse({
      firstName: "Ana",
      lastName: "Pérez",
      phone: "   ",
    });
    expect(r.phone).toBeUndefined();
  });

  test("un teléfono escrito se valida igual", () => {
    const r = myProfileSchema.safeParse({
      firstName: "Ana",
      lastName: "Pérez",
      phone: "123",
    });
    expect(r.success).toBe(false);
  });

  test("un email que se cuele en la entrada se descarta", () => {
    const r = myProfileSchema.parse({
      firstName: "Ana",
      lastName: "Pérez",
      phone: "1155550000",
      email: "otra@ejemplo.test",
    });
    expect(r).not.toHaveProperty("email");
  });
});

describe("la contraseña nueva", () => {
  test("las dos tienen que coincidir, y el error va en la segunda", () => {
    const r = changePasswordSchema.safeParse({
      current: "la-de-antes",
      newPassword: "una-clave-larga",
      repeated: "otra-clave-larga",
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["repeated"]);
  });

  test("con menos de 8 caracteres no pasa", () => {
    const r = changePasswordSchema.safeParse({
      current: "la-de-antes",
      newPassword: "corta",
      repeated: "corta",
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["newPassword"]);
  });

  test("quien no tiene contraseña puede no mandar la actual", () => {
    // Si hace falta o no lo decide la acción, con la sesión (RF-06).
    const r = changePasswordSchema.safeParse({
      newPassword: "una-clave-larga",
      repeated: "una-clave-larga",
    });
    expect(r.success).toBe(true);
  });
});
