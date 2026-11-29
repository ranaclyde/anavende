import { expect } from "vitest";

import { db } from "@/db";
import { errorReason } from "@/tests/support/errors";

/**
 * Para consultas y restricciones. Los tests de concurrencia usan
 * `support/catalog.ts`, que limpia por borrado (ver ahí por qué).
 */

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

class Rollback extends Error {
  constructor() {
    super("revertir");
  }
}

export async function inRolledBackTransaction(
  fn: (tx: Tx) => Promise<void>,
): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      await fn(tx);
      // Tirar es la única forma de que no commitee; el `catch` deja pasar
      // cualquier otro error para no convertir un test roto en verde.
      throw new Rollback();
    });
  } catch (e) {
    if (!(e instanceof Rollback)) throw e;
  }
}

/**
 * Va en un SAVEPOINT (`tx.transaction()`) y el error se atrapa afuera: atrapado
 * adentro, el driver libera el savepoint sobre una transacción ya abortada y
 * todo lo siguiente falla con `current transaction is aborted`.
 */
export async function rejects(
  tx: Tx,
  fn: (sp: Tx) => Promise<unknown>,
  /** Pasarlo casi siempre: sin él, una consulta mal escrita también «rechaza». */
  reason?: RegExp,
): Promise<void> {
  let error: unknown;

  try {
    await tx.transaction(async (sp) => {
      await fn(sp);
    });
  } catch (e) {
    error = e;
  }

  expect(error, "la operación se aceptó, y no debía").toBeDefined();

  if (reason) expect(errorReason(error)).toMatch(reason);
}
