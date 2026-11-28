import "server-only";

import { sql } from "drizzle-orm";

import type { db } from "@/db";
import { domainError } from "@/lib/errors";

// Las operaciones de stock de TECHNICAL-SPEC §8. Nada fuera de este archivo
// escribe `stock_total` ni `reserved_stock`: el ABM de variantes llama a `adjust()`.

/** El `tx` de `db.transaction`. */
export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

type StockCounters = { stockTotal: number; reservedStock: number };

type Trail = {
  variantId: string;
  /** NULL cuando lo dispara el comprador y no la vendedora. */
  actorUserId?: string | null;
  orderId?: string | null;
  returnId?: string | null;
  note?: string | null;
};

type MovementType =
  "ajuste" | "reserva" | "liberacion" | "venta" | "devolucion";

/**
 * Los paréntesis alrededor de `where` no son de estilo: `AND` precede a `OR`,
 * y sin ellos una condición con `OR` deja de filtrar por `id` y toca otras variantes.
 */
async function move(
  tx: Transaction,
  trail: Trail,
  movement: {
    set: ReturnType<typeof sql>;
    where: ReturnType<typeof sql>;
    type: MovementType;
    /** Ya con signo, tal como se asienta. */
    quantity: number;
    /** Se llama si el `UPDATE` no toca filas y la variante existe. */
    onNoMatch: () => never;
  },
): Promise<StockCounters> {
  const rows = await tx.execute<StockCounters>(sql`
    UPDATE product_variants
       SET ${movement.set},
           updated_at = now()
     WHERE id = ${trail.variantId}
       AND (${movement.where})
    RETURNING stock_total AS "stockTotal",
              reserved_stock AS "reservedStock"`);

  const after = rows[0];

  if (!after) {
    const exists = await tx.execute<{ one: number }>(sql`
      SELECT 1 AS one FROM product_variants WHERE id = ${trail.variantId}`);
    if (exists.length === 0) throw domainError("NOT_FOUND");
    movement.onNoMatch();
  }

  await tx.execute(sql`
    INSERT INTO stock_movements
      (variant_id, type, quantity, stock_after, reserved_after,
       order_id, return_id, actor_user_id, note)
    VALUES
      (${trail.variantId}, ${movement.type}, ${movement.quantity},
       ${after.stockTotal}, ${after.reservedStock},
       ${trail.orderId ?? null}, ${trail.returnId ?? null},
       ${trail.actorUserId ?? null}, ${trail.note ?? null})`);

  return after;
}

function requirePositiveQuantity(quantity: number): void {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new TypeError(
      `La cantidad tiene que ser un entero positivo, llegó ${quantity}.`,
    );
  }
}

export async function reserve(
  tx: Transaction,
  args: Trail & { quantity: number },
): Promise<StockCounters> {
  requirePositiveQuantity(args.quantity);
  return move(tx, args, {
    set: sql`reserved_stock = reserved_stock + ${args.quantity}`,
    where: sql`stock_total - reserved_stock >= ${args.quantity}`,
    type: "reserva",
    quantity: args.quantity,
    onNoMatch: () => {
      throw domainError("INSUFFICIENT_STOCK", { variantId: args.variantId });
    },
  });
}

/**
 * Si no hay tanto reservado, quien llamó se desincronizó: es un bug, no un
 * resultado del negocio. Por eso `Error` y no `DomainError`, para que llegue a Sentry.
 */
export async function release(
  tx: Transaction,
  args: Trail & { quantity: number },
): Promise<StockCounters> {
  requirePositiveQuantity(args.quantity);
  return move(tx, args, {
    set: sql`reserved_stock = reserved_stock - ${args.quantity}`,
    where: sql`reserved_stock >= ${args.quantity}`,
    type: "liberacion",
    quantity: -args.quantity,
    onNoMatch: () => {
      throw new Error(
        `Se intentó liberar ${args.quantity} de la variante ${args.variantId}, ` +
          "que no tiene tanto reservado. La reserva y la orden se desincronizaron.",
      );
    },
  });
}

/**
 * Con `fromReservation: false` (orden manual cargada como finalizada, RF-24) el
 * total puede quedar negativo, y no es un error: TECHNICAL-SPEC §5.4.
 */
export async function sell(
  tx: Transaction,
  args: Trail & { quantity: number; fromReservation?: boolean },
): Promise<StockCounters> {
  requirePositiveQuantity(args.quantity);
  const fromReservation = args.fromReservation ?? true;

  return move(tx, args, {
    set: fromReservation
      ? sql`stock_total = stock_total - ${args.quantity},
            reserved_stock = reserved_stock - ${args.quantity}`
      : sql`stock_total = stock_total - ${args.quantity}`,
    where: fromReservation
      ? sql`reserved_stock >= ${args.quantity}`
      : // La guarda del CHECK `reserved_within_total`, repetida en el WHERE para
        // que salga como INSUFFICIENT_STOCK y no como error de integridad en Sentry.
        sql`stock_total - ${args.quantity} < 0
            OR reserved_stock <= stock_total - ${args.quantity}`,
    type: "venta",
    quantity: -args.quantity,
    onNoMatch: () => {
      if (fromReservation) {
        throw new Error(
          `Se intentó vender ${args.quantity} de la variante ${args.variantId} ` +
            "sin que estuvieran reservadas. La orden y el stock se desincronizaron.",
        );
      }
      throw domainError("INSUFFICIENT_STOCK", {
        variantId: args.variantId,
        message:
          "Esa cantidad dejaría el stock por debajo de lo que ya está " +
          "reservado en órdenes activas. Resolvé esas órdenes primero.",
      });
    },
  });
}

export async function restock(
  tx: Transaction,
  args: Trail & { quantity: number },
): Promise<StockCounters> {
  requirePositiveQuantity(args.quantity);
  return move(tx, args, {
    set: sql`stock_total = stock_total + ${args.quantity}`,
    // Sin condición a propósito: subir el total no puede romper ningún CHECK.
    where: sql`true`,
    type: "devolucion",
    quantity: args.quantity,
    onNoMatch: () => {
      // Inalcanzable: con `true`, cero filas solo es una variante que no existe.
      throw new Error("reponer(): el UPDATE no encontró la fila.");
    },
  });
}

/** La inversa de `restock`, para anular una devolución (TECHNICAL-SPEC §8.1). */
export async function revertRestock(
  tx: Transaction,
  args: Trail & { quantity: number },
): Promise<StockCounters> {
  requirePositiveQuantity(args.quantity);
  return move(tx, args, {
    set: sql`stock_total = stock_total - ${args.quantity}`,
    // La misma guarda que `sell` sin reserva: el total puede quedar negativo
    // si mientras tanto se vendió lo que había vuelto.
    where: sql`stock_total - ${args.quantity} < 0
               OR reserved_stock <= stock_total - ${args.quantity}`,
    type: "devolucion",
    quantity: -args.quantity,
    onNoMatch: () => {
      throw domainError("INSUFFICIENT_STOCK", {
        variantId: args.variantId,
        message:
          "Anular esa devolución dejaría el stock por debajo de lo que ya " +
          "está reservado en órdenes activas. Resolvé esas órdenes primero.",
      });
    },
  });
}

/**
 * Asigna el total, no lo suma. Es la única con `SELECT … FOR UPDATE`: el
 * asiento lleva la diferencia, y el valor anterior no se puede mover entre la
 * lectura y la escritura (TECHNICAL-SPEC §8.3).
 */
export async function adjust(
  tx: Transaction,
  args: Trail & { newTotal: number },
): Promise<StockCounters> {
  if (!Number.isInteger(args.newTotal) || args.newTotal < 0) {
    throw new TypeError(
      `El stock ajustado tiene que ser un entero de cero para arriba, llegó ${args.newTotal}.`,
    );
  }

  const [before] = await tx.execute<StockCounters>(sql`
    SELECT stock_total AS "stockTotal", reserved_stock AS "reservedStock"
      FROM product_variants
     WHERE id = ${args.variantId}
       FOR UPDATE`);

  if (!before) throw domainError("NOT_FOUND");

  if (before.reservedStock > args.newTotal) {
    // El CHECK `reserved_within_total` lo rechazaría como error de integridad,
    // que llega a Sentry como incidente; es un resultado del negocio.
    const n = before.reservedStock;
    throw domainError("INSUFFICIENT_STOCK", {
      variantId: args.variantId,
      reservedStock: n,
      message: `Hay ${n} ${n === 1 ? "unidad reservada" : "unidades reservadas"} en órdenes activas, así que el stock no puede bajar de ${n}.`,
    });
  }

  const difference = args.newTotal - before.stockTotal;

  // Sin diferencia no hay asiento, pero `updated_at` se toca igual: la vendedora guardó.
  await tx.execute(sql`
    UPDATE product_variants
       SET stock_total = ${args.newTotal},
           updated_at = now()
     WHERE id = ${args.variantId}`);

  if (difference !== 0) {
    await tx.execute(sql`
      INSERT INTO stock_movements
        (variant_id, type, quantity, stock_after, reserved_after,
         order_id, return_id, actor_user_id, note)
      VALUES
        (${args.variantId}, 'ajuste', ${difference},
         ${args.newTotal}, ${before.reservedStock},
         ${args.orderId ?? null}, ${args.returnId ?? null},
         ${args.actorUserId ?? null}, ${args.note ?? null})`);
  }

  return { stockTotal: args.newTotal, reservedStock: before.reservedStock };
}
