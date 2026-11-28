import { db } from "@/db";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Dos transacciones solapadas de verdad sobre la misma fila. Un `Promise.all`
 * no alcanza: la primera puede commitear entera antes de que abra la segunda.
 * Acá la primera escribe y queda abierta; la segunda se bloquea en el `UPDATE`
 * y, al commitear la primera, reevalúa su `WHERE` contra la fila ya cambiada.
 * Los 150 ms son el margen para que la segunda llegue a bloquearse.
 */
export async function twoAtOnce<A, B>(
  first: (tx: Transaction) => Promise<A>,
  second: (tx: Transaction) => Promise<B>,
): Promise<[PromiseSettledResult<A>, PromiseSettledResult<B>]> {
  let signalWritten!: () => void;
  const written = new Promise<void>((r) => {
    signalWritten = r;
  });

  let allowCommit!: () => void;
  const canCommit = new Promise<void>((r) => {
    allowCommit = r;
  });

  const jobA = db.transaction(async (tx) => {
    const result = await first(tx);
    signalWritten();
    // La transacción sigue abierta acá: los bloqueos que tomó no se sueltan.
    await canCommit;
    return result;
  });

  // Si la primera falla antes de avisar, no hay que esperarla para siempre.
  await Promise.race([written, jobA.catch(() => undefined)]);

  const jobB = db.transaction(second);

  await new Promise((r) => setTimeout(r, 150));
  allowCommit();

  return Promise.allSettled([jobA, jobB]) as Promise<
    [PromiseSettledResult<A>, PromiseSettledResult<B>]
  >;
}

/**
 * Lo mismo para funciones que abren su propia transacción (como
 * `createOrderFromCart()`): una tercera transacción retiene el bloqueo de
 * la fila hasta que las dos quedan esperándola, y recién ahí lo suelta.
 */
export async function twoCompeting<A, B>(
  takeLock: (tx: Transaction) => Promise<void>,
  a: () => Promise<A>,
  b: () => Promise<B>,
): Promise<[PromiseSettledResult<A>, PromiseSettledResult<B>]> {
  let signalLocked!: () => void;
  const locked = new Promise<void>((r) => {
    signalLocked = r;
  });

  let release!: () => void;
  const canRelease = new Promise<void>((r) => {
    release = r;
  });

  const holder = db.transaction(async (tx) => {
    await takeLock(tx);
    signalLocked();
    await canRelease;
  });

  await Promise.race([locked, holder.catch(() => undefined)]);

  const jobA = a();
  const jobB = b();

  // El margen para que las dos lleguen a la fila y se queden esperándola.
  await new Promise((r) => setTimeout(r, 200));
  release();
  await holder;

  return Promise.allSettled([jobA, jobB]) as Promise<
    [PromiseSettledResult<A>, PromiseSettledResult<B>]
  >;
}
