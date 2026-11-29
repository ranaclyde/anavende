import "server-only";

import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";

import { db } from "@/db";
import { addresses } from "@/db/schema";
import { domainError } from "@/lib/errors";
import { MAX_ADDRESSES } from "@/modules/users/addresses/constants";

/**
 * El `userId` sale de la sesión y va en cada `WHERE` junto al id: sin RLS, es
 * la única barrera entre compradores (§13.8). Una dirección ajena da
 * NOT_FOUND, igual que una que no existe.
 */

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type Address = {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  street: string;
  number: string;
  apartment: string | null;
  notes: string | null;
  city: string;
  province: string;
  postalCode: string | null;
  isDefault: boolean;
};

export type AddressData = Omit<Address, "id" | "isDefault">;

const columns = {
  id: addresses.id,
  label: addresses.label,
  recipientName: addresses.recipientName,
  phone: addresses.phone,
  street: addresses.street,
  number: addresses.number,
  apartment: addresses.apartment,
  notes: addresses.notes,
  city: addresses.city,
  province: addresses.province,
  postalCode: addresses.postalCode,
  isDefault: addresses.isDefault,
};

export async function listAddresses(userId: string): Promise<Address[]> {
  return db
    .select(columns)
    .from(addresses)
    .where(and(eq(addresses.userId, userId), isNull(addresses.deletedAt)))
    .orderBy(desc(addresses.isDefault), asc(addresses.createdAt));
}

export async function readAddress(
  userId: string,
  id: string,
): Promise<Address | null> {
  const [d] = await db
    .select(columns)
    .from(addresses)
    .where(
      and(
        eq(addresses.id, id),
        eq(addresses.userId, userId),
        isNull(addresses.deletedAt),
      ),
    )
    .limit(1);
  return d ?? null;
}

/**
 * Sin esto, dos pestañas leerían «2» a la vez y guardarían la cuarta. `NO KEY`
 * no frena a quien inserta algo que apunta al perfil (pide `KEY SHARE`).
 */
async function lockCustomer(tx: Tx, userId: string): Promise<void> {
  await tx.execute(sql`
    SELECT 1 FROM user_profiles WHERE id = ${userId} FOR NO KEY UPDATE`);
}

async function countLive(tx: Tx, userId: string): Promise<number> {
  const [row] = await tx.execute<{ n: number }>(sql`
    SELECT count(*)::int AS n FROM addresses
     WHERE user_id = ${userId} AND deleted_at IS NULL`);
  return row.n;
}

export async function addAddress(
  userId: string,
  data: AddressData,
): Promise<{ id: string; isDefault: boolean }> {
  return db.transaction(async (tx) => {
    await lockCustomer(tx, userId);
    const howMany = await countLive(tx, userId);

    if (howMany >= MAX_ADDRESSES) {
      throw domainError("VALIDATION", {
        message: `Podés guardar hasta ${MAX_ADDRESSES} direcciones. Eliminá una para agregar otra.`,
      });
    }

    const [newPassword] = await tx
      .insert(addresses)
      .values({ ...data, userId, isDefault: howMany === 0 })
      .returning({ id: addresses.id, isDefault: addresses.isDefault });

    return { id: newPassword.id, isDefault: newPassword.isDefault };
  });
}

export async function editAddress(
  userId: string,
  id: string,
  data: AddressData,
): Promise<void> {
  const rows = await db
    .update(addresses)
    .set(data)
    .where(
      and(
        eq(addresses.id, id),
        eq(addresses.userId, userId),
        isNull(addresses.deletedAt),
      ),
    )
    .returning({ id: addresses.id });

  if (rows.length === 0) throw domainError("NOT_FOUND");
}

/**
 * Primero se apaga la anterior: al revés, el índice parcial
 * `one_default_address_per_user` rechaza el instante con dos.
 */
export async function setDefault(userId: string, id: string): Promise<void> {
  await db.transaction(async (tx) => {
    await lockCustomer(tx, userId);

    const [exists] = await tx.execute<{ id: string }>(sql`
      SELECT id FROM addresses
       WHERE id = ${id} AND user_id = ${userId} AND deleted_at IS NULL`);
    if (!exists) throw domainError("NOT_FOUND");

    await tx.execute(sql`
      UPDATE addresses SET is_default = false
       WHERE user_id = ${userId} AND is_default AND deleted_at IS NULL
         AND id <> ${id}`);
    await tx.execute(sql`
      UPDATE addresses SET is_default = true WHERE id = ${id}`);
  });
}

/** Si era la predeterminada, pasa a serlo la más antigua de las que quedan. */
export async function deleteAddress(userId: string, id: string): Promise<void> {
  await db.transaction(async (tx) => {
    await lockCustomer(tx, userId);

    // El `FROM` lee la fila de antes: el `RETURNING` dice si era la
    // predeterminada, que es justo lo que el `SET` borra.
    const [deleted] = await tx.execute<{ wasDefault: boolean }>(sql`
      UPDATE addresses a
         SET deleted_at = now(), is_default = false
        FROM (SELECT id, is_default FROM addresses
               WHERE id = ${id} AND user_id = ${userId}
                 AND deleted_at IS NULL) antes
       WHERE a.id = antes.id
      RETURNING antes.is_default AS "wasDefault"`);

    if (!deleted) throw domainError("NOT_FOUND");

    if (deleted.wasDefault) {
      await tx.execute(sql`
        UPDATE addresses SET is_default = true
         WHERE id = (SELECT id FROM addresses
                      WHERE user_id = ${userId} AND deleted_at IS NULL
                      ORDER BY created_at, id
                      LIMIT 1)`);
    }
  });
}
