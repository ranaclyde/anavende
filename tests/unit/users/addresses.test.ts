import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test } from "vitest";

import { db } from "@/db";
import {
  addAddress,
  editAddress,
  deleteAddress,
  setDefault,
  readAddress,
  type AddressData,
} from "@/modules/users/addresses/operations";
import {
  toAddressData,
  addressSchema,
} from "@/modules/users/addresses/schemas";
import { cleanCustomers, createCustomer } from "@/tests/support/customers";
import { twoCompeting } from "@/tests/support/concurrency";

/**
 * La libreta de direcciones — RF-09, TS §5.5. `createCustomer()` ya trae una
 * dirección predeterminada, «Casa».
 */

afterEach(cleanCustomers);

const data = (label: string): AddressData => ({
  label,
  recipientName: "Compradora de prueba",
  phone: "+5492920555555",
  street: "Belgrano",
  number: "123",
  apartment: null,
  notes: null,
  city: "Viedma",
  province: "Río Negro",
  postalCode: "8500",
});

async function addressBook(userId: string) {
  return [
    ...(await db.execute<{ label: string; isDefault: boolean }>(sql`
      SELECT label, is_default AS "isDefault" FROM addresses
       WHERE user_id = ${userId} AND deleted_at IS NULL
       ORDER BY created_at, id`)),
  ];
}

describe("cuántas y cuál es la predeterminada", () => {
  test("la primera dirección es la predeterminada, y las siguientes no", async () => {
    const { userId } = await createCustomer();
    await db.execute(sql`DELETE FROM addresses WHERE user_id = ${userId}`);

    expect(await addAddress(userId, data("Casa"))).toMatchObject({
      isDefault: true,
    });
    expect(await addAddress(userId, data("Trabajo"))).toMatchObject({
      isDefault: false,
    });
  });

  test("con 3 direcciones, la cuarta no entra y lo dice", async () => {
    const { userId } = await createCustomer();
    await addAddress(userId, data("Trabajo"));
    await addAddress(userId, data("Mamá"));

    await expect(addAddress(userId, data("Otra"))).rejects.toMatchObject({
      code: "VALIDATION",
      message:
        "Podés guardar hasta 3 direcciones. Eliminá una para agregar otra.",
    });
    expect(await addressBook(userId)).toHaveLength(3);
  });

  test("las eliminadas no cuentan para el máximo", async () => {
    const { userId, addressId } = await createCustomer();
    await addAddress(userId, data("Trabajo"));
    await addAddress(userId, data("Mamá"));

    await deleteAddress(userId, addressId);
    await addAddress(userId, data("Otra"));

    expect(await addressBook(userId)).toHaveLength(3);
  });

  test("dos pestañas guardando a la vez no llegan a la cuarta", async () => {
    const { userId } = await createCustomer();
    await addAddress(userId, data("Trabajo"));

    // Las dos leen «hay 2» si nadie las ordena. El bloqueo del comprador es lo
    // que hace que la segunda lea «hay 3» y se frene.
    const [a, b] = await twoCompeting(
      async (tx) => {
        await tx.execute(sql`
          SELECT 1 FROM user_profiles WHERE id = ${userId} FOR NO KEY UPDATE`);
      },
      () => addAddress(userId, data("Pestaña A")),
      () => addAddress(userId, data("Pestaña B")),
    );

    const statuses = [a.status, b.status].sort();
    expect(statuses).toEqual(["fulfilled", "rejected"]);
    expect(await addressBook(userId)).toHaveLength(3);
  });

  test("hacer predeterminada otra deja una sola", async () => {
    const { userId } = await createCustomer();
    const { id } = await addAddress(userId, data("Trabajo"));

    await setDefault(userId, id);

    expect(await addressBook(userId)).toEqual([
      { label: "Casa", isDefault: false },
      { label: "Trabajo", isDefault: true },
    ]);
  });

  test("eliminar la predeterminada le pasa el lugar a la más antigua que queda", async () => {
    const { userId, addressId } = await createCustomer();
    await addAddress(userId, data("Trabajo"));
    await addAddress(userId, data("Mamá"));

    await deleteAddress(userId, addressId);

    expect(await addressBook(userId)).toEqual([
      { label: "Trabajo", isDefault: true },
      { label: "Mamá", isDefault: false },
    ]);
  });

  test("eliminar la única deja la libreta vacía, sin error", async () => {
    const { userId, addressId } = await createCustomer();
    await deleteAddress(userId, addressId);
    expect(await addressBook(userId)).toEqual([]);
  });

  test("la baja es lógica: la fila sigue, marcada", async () => {
    const { userId, addressId } = await createCustomer();
    await deleteAddress(userId, addressId);

    const [row] = await db.execute<{ deletedAt: Date | null }>(sql`
      SELECT deleted_at AS "deletedAt" FROM addresses WHERE id = ${addressId}`);
    expect(row.deletedAt).not.toBeNull();
  });

  test("una dirección de «Otra localidad cercana» se guarda sin código postal", async () => {
    const { userId } = await createCustomer();
    const { id } = await addAddress(userId, {
      ...data("Campo"),
      city: "Guardia Mitre",
      postalCode: null,
    });

    expect(await readAddress(userId, id)).toMatchObject({
      city: "Guardia Mitre",
      postalCode: null,
    });
  });
});

describe("la libreta de otro no se toca", () => {
  test("leer, editar, elegir y eliminar una dirección ajena responde como si no existiera", async () => {
    const owner = await createCustomer();
    const other = await createCustomer();

    expect(await readAddress(other.userId, owner.addressId)).toBeNull();
    await expect(
      editAddress(other.userId, owner.addressId, data("Robada")),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      setDefault(other.userId, owner.addressId),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      deleteAddress(other.userId, owner.addressId),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    expect(await addressBook(owner.userId)).toEqual([
      { label: "Casa", isDefault: true },
    ]);
  });
});

describe("lo que llega del formulario", () => {
  const valid = {
    label: "Casa",
    recipientName: "Ana Pérez",
    phone: "2920 55-5555",
    street: "Belgrano",
    number: "123",
    apartment: "",
    locality: "Viedma",
    otherLocality: "",
    otherProvince: "",
    notes: "",
  };

  const saved = (input: typeof valid) =>
    toAddressData(addressSchema.parse(input));

  test("normaliza el teléfono y guarda lo opcional vacío como null", () => {
    const r = saved(valid);
    expect(r.phone).toBe("+5492920555555");
    expect(r.apartment).toBeNull();
    expect(r.notes).toBeNull();
  });

  test("la provincia y el código postal salen de la localidad", () => {
    expect(saved(valid)).toMatchObject({
      city: "Viedma",
      province: "Río Negro",
      postalCode: "8500",
    });
    expect(saved({ ...valid, locality: "Carmen de Patagones" })).toMatchObject({
      city: "Carmen de Patagones",
      province: "Buenos Aires",
      postalCode: "8504",
    });
  });

  test("«Otra localidad cercana» guarda el nombre y la provincia que se eligieron, sin código postal", () => {
    expect(
      saved({
        ...valid,
        locality: "otra",
        otherLocality: "Guardia Mitre",
        otherProvince: "Río Negro",
      }),
    ).toMatchObject({
      city: "Guardia Mitre",
      province: "Río Negro",
      postalCode: null,
    });
  });

  test("«Otra» sin nombre ni provincia no pasa, y cada error va en su campo", () => {
    const r = addressSchema.safeParse({ ...valid, locality: "otra" });
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.path[0]).sort()).toEqual([
      "otherLocality",
      "otherProvince",
    ]);
  });

  test("una localidad fuera de la zona no pasa, aunque se fuerce desde afuera", () => {
    const r = addressSchema.safeParse({ ...valid, locality: "Rosario" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["locality"]);
  });

  test("con «Otra», una provincia que no es de la zona no pasa", () => {
    const r = addressSchema.safeParse({
      ...valid,
      locality: "otra",
      otherLocality: "Rosario",
      otherProvince: "Santa Fe",
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["otherProvince"]);
  });
});
