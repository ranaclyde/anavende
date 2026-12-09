import "server-only";

import { and, eq, isNull, sql } from "drizzle-orm";

import { db } from "@/db";
import { userProfiles } from "@/db/schema";
import { domainError } from "@/lib/errors";

/**
 * `userId` sale de la sesión y nunca de la entrada (§13.8): sin RLS, es la
 * única barrera entre una cuenta y otra. El email no se edita acá: lo guarda
 * GoTrue y esta tabla tiene solo una copia.
 */
export async function updateProfile(
  userId: string,
  data: { firstName: string; lastName: string; phone?: string },
): Promise<void> {
  const rows = await db
    .update(userProfiles)
    .set({ ...data, updatedAt: sql`now()` })
    .where(withPhoneRule(userId, data.phone))
    .returning({ id: userProfiles.id });

  if (rows.length === 0) {
    throw phoneRequired("Necesitamos tu teléfono para coordinar la entrega.");
  }
}

/**
 * El teléfono puede faltar, no perderse (§5.3): sin teléfono escrito, solo
 * se guarda si la cuenta tampoco tenía. En el `WHERE`, para que lo decida la
 * misma sentencia que escribe.
 */
export function withPhoneRule(userId: string, phone: string | undefined) {
  return phone === undefined
    ? and(eq(userProfiles.id, userId), isNull(userProfiles.phone))
    : eq(userProfiles.id, userId);
}

export function phoneRequired(message: string) {
  return domainError("VALIDATION", {
    fields: { properties: { phone: { errors: [message] } } },
  });
}
