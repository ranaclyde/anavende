import { inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { db } from "@/db";
import { paymentMethods } from "@/db/schema";
import {
  deleteFiles,
  logoKeys,
  publishLogo,
  removeLogo,
} from "@/modules/media/upload";
import { fileKey, LOGO_SIZES } from "@/modules/media/sizes";
import { listPaymentMethods } from "@/modules/settings/queries";
import {
  createPaymentMethodInput,
  editPaymentMethodInput,
} from "@/modules/settings/schemas";
import { exists, png } from "@/tests/support/images";

/**
 * RF-19, RN-01, §9.1, §9.2. Contra Postgres y Storage de verdad:
 *
 *   · El orden sin huecos ni repetidos después de mover y borrar: `sort_order`
 *     también da la posición del próximo que se cree.
 *   · El listado, mover y renumerar ordenan IGUAL; si no, la flecha movería
 *     el de al lado.
 *   · Los logos (la misma canalización que las marcas): los dos tamaños, el
 *     anterior borrado al reemplazar y nada suelto cuando la fila se va.
 *
 * Los tests de orden y de logo son SECUENCIALES, como el flujo que imitan:
 * Vitest los corre en orden de declaración.
 */

describe("validación (RF-19)", () => {
  test("un medio de pago sin descripción es válido", () => {
    expect(
      createPaymentMethodInput.safeParse({ name: "Transferencia" }).success,
    ).toBe(true);
  });

  test("…y la descripción vacía se guarda como NULL, no como cadena vacía", () => {
    // La diferencia se ve en la tienda: `null` no pinta el renglón, `""` pinta
    // uno vacío que corre todo lo de abajo.
    expect(
      createPaymentMethodInput.safeParse({ name: "Transferencia" }).data
        ?.description,
    ).toBeNull();
  });

  test("la descripción se recorta", () => {
    expect(
      createPaymentMethodInput.safeParse({
        name: "Efectivo",
        description: "  10% off  ",
      }).data?.description,
    ).toBe("10% off");
  });

  test("un nombre de una letra se rechaza", () => {
    expect(createPaymentMethodInput.safeParse({ name: "X" }).success).toBe(
      false,
    );
  });

  test("una descripción de más de 120 caracteres se rechaza", () => {
    expect(
      createPaymentMethodInput.safeParse({
        name: "Transferencia",
        description: "x".repeat(121),
      }).success,
    ).toBe(false);
  });

  test("editar sin id se rechaza", () => {
    expect(
      editPaymentMethodInput.safeParse({ name: "Transferencia" }).success,
    ).toBe(false);
  });
});

describe("contra la base y contra Storage", () => {
  const brand = String(Date.now());
  const created: string[] = [];
  const files: string[] = [];

  let a: { id: string; sortOrder: number };
  let b: { id: string; sortOrder: number };
  let c: { id: string; sortOrder: number };
  let previous = 0;

  /** El mismo INSERT que la Server Action, sin la sesión. */
  async function create(name: string) {
    const [row] = await db.execute<{ id: string; sortOrder: number }>(sql`
      INSERT INTO payment_methods (name, sort_order)
      VALUES (${name},
              (SELECT coalesce(max(sort_order), -1) + 1 FROM payment_methods))
      RETURNING id, sort_order AS "sortOrder"`);
    created.push(row.id);
    return row;
  }

  async function positions() {
    return db.execute<{ id: string; name: string; sortOrder: number }>(sql`
      SELECT id, name, sort_order AS "sortOrder" FROM payment_methods
       ORDER BY sort_order, immutable_unaccent(lower(name))`);
  }

  /** Los nombres en orden, recortados a la primera palabra. */
  const names = async () =>
    (await positions()).map((f) => f.name.split(" ")[0]).join(",");

  /**
   * La MISMA lógica de `modules/settings/actions.ts`, con el `FOR UPDATE`: sin
   * él, dos flechas casi a la vez calculan sobre un orden que ya cambió.
   */
  async function move(id: string, direction: "arriba" | "abajo") {
    await db.transaction(async (tx) => {
      const rows = await tx.execute<{ id: string }>(sql`
        SELECT id FROM payment_methods
         ORDER BY sort_order, immutable_unaccent(lower(name))
           FOR UPDATE`);
      const ids = rows.map((f) => f.id);
      const from = ids.indexOf(id);
      const to = direction === "arriba" ? from - 1 : from + 1;
      if (to < 0 || to >= ids.length) return;
      [ids[from], ids[to]] = [ids[to], ids[from]];
      for (const [n, which] of ids.entries()) {
        await tx.execute(
          sql`UPDATE payment_methods SET sort_order = ${n} WHERE id = ${which}`,
        );
      }
    });
  }

  beforeAll(async () => {
    const [{ n }] = await db.execute<{ n: number }>(
      sql`SELECT count(*)::int AS n FROM payment_methods`,
    );
    previous = n;

    a = await create(`Transferencia ${brand}`);
    b = await create(`Efectivo ${brand}`);
    c = await create(`Mercado Pago ${brand}`);
  });

  afterAll(async () => {
    if (created.length) {
      await db
        .delete(paymentMethods)
        .where(inArray(paymentMethods.id, created));
    }
    await deleteFiles(files);
  });

  describe("el orden (RF-19)", () => {
    test("cada alta se agrega al final, sin pisar al anterior", () => {
      expect([a.sortOrder, b.sortOrder, c.sortOrder]).toEqual([
        previous,
        previous + 1,
        previous + 2,
      ]);
    });

    // Se compara con `endsWith` y no con igualdad: la base local puede tener
    // medios de pago cargados antes, y el test no es sobre ellos.
    test("el listado respeta el orden configurado", async () => {
      expect(await names()).toMatch(/Transferencia,Efectivo,Mercado$/);
    });

    test("mover uno hacia arriba lo intercambia con el de encima", async () => {
      await move(c.id, "arriba");
      expect(await names()).toMatch(/Transferencia,Mercado,Efectivo$/);
    });

    test("…y otra vez lo deja primero", async () => {
      await move(c.id, "arriba");
      expect(await names()).toMatch(/Mercado,Transferencia,Efectivo$/);
    });

    test("subir el primero no falla y no cambia nada: el borde no es un error", async () => {
      // El primero DE LA TABLA, no el de los tres que creó el test: la base
      // local puede tener medios de pago de antes, y con `c.id` no habría borde.
      const [first] = await positions();
      const before = await names();
      await move(first.id, "arriba");
      expect(await names()).toBe(before);
    });

    test("bajar deshace el movimiento", async () => {
      await move(c.id, "abajo");
      expect(await names()).toMatch(/Transferencia,Mercado,Efectivo$/);
    });

    test("después de mover, las posiciones quedan 0, 1, 2… sin huecos", async () => {
      const orderNumbers = (await positions()).map((f) => f.sortOrder);
      expect(orderNumbers).toEqual(orderNumbers.map((_, i) => i));
    });
  });

  describe("el logo, que comparte canalización con las marcas", () => {
    let uploaded: { logoKey: string };
    let replacement: { logoKey: string };

    test("se guarda bajo su propia carpeta (§9.2)", async () => {
      uploaded = await publishLogo({
        target: "medio-de-pago",
        id: a.id,
        file: await png(),
      });
      files.push(...LOGO_SIZES.map((t) => fileKey(uploaded.logoKey, t.suffix)));

      expect(uploaded.logoKey).toMatch(new RegExp(`^medios-de-pago/${a.id}/`));
    });

    test(`suben los ${LOGO_SIZES.length} tamaños del logo`, async () => {
      const present = await Promise.all(
        LOGO_SIZES.map((t) => exists(fileKey(uploaded.logoKey, t.suffix))),
      );
      expect(present).toEqual(LOGO_SIZES.map(() => true));
    });

    test("…y el tamaño `detail` no se genera: un logo no tiene dónde usarlo", async () => {
      // Generarlo sería un archivo de 1400px por logo que nadie pide nunca,
      // ocupando lugar para siempre.
      expect(await exists(fileKey(uploaded.logoKey, "detail"))).toBe(false);
    });

    test("la fila guarda la CLAVE, no la URL (§9.4)", async () => {
      const [f] = await db.execute<{ logoKey: string }>(
        sql`SELECT logo_key AS "logoKey" FROM payment_methods WHERE id = ${a.id}`,
      );
      // Guardar la URL ataría las filas al backend de almacenamiento del día
      // en que se escribieron.
      expect(f.logoKey).toBe(uploaded.logoKey);
    });

    test("el listado devuelve la URL ya resuelta, en el tamaño chico", async () => {
      const { items } = await listPaymentMethods();
      expect(items.find((m) => m.id === a.id)?.logoUrl).toContain(
        uploaded.logoKey,
      );
    });

    test("reemplazar el logo escribe una clave nueva", async () => {
      replacement = await publishLogo({
        target: "medio-de-pago",
        id: a.id,
        file: await png(240, 240),
      });
      files.push(
        ...LOGO_SIZES.map((t) => fileKey(replacement.logoKey, t.suffix)),
      );

      expect(replacement.logoKey).not.toBe(uploaded.logoKey);
    });

    test("…y borra los archivos del anterior, que si no quedan para siempre", async () => {
      expect(await exists(fileKey(uploaded.logoKey, "thumb"))).toBe(false);
    });

    test("quitar el logo deja la columna en NULL y se lleva los archivos", async () => {
      await removeLogo("medio-de-pago", a.id);

      const [f] = await db.execute<{ logoKey: string | null }>(
        sql`SELECT logo_key AS "logoKey" FROM payment_methods WHERE id = ${a.id}`,
      );
      expect(f.logoKey).toBeNull();
      expect(await exists(fileKey(replacement.logoKey, "thumb"))).toBe(false);
    });
  });

  describe("borrar (RN-11 no le cabe)", () => {
    let withFiles: { logoKey: string };
    let toDelete: string[];

    test("se leen las claves ANTES del DELETE", async () => {
      withFiles = await publishLogo({
        target: "medio-de-pago",
        id: b.id,
        file: await png(),
      });
      files.push(
        ...LOGO_SIZES.map((t) => fileKey(withFiles.logoKey, t.suffix)),
      );

      // Antes del DELETE: después la fila ya no está, las claves no se pueden
      // averiguar y los archivos quedarían huérfanos en el bucket.
      toDelete = await logoKeys("medio-de-pago", b.id);
      expect(toDelete).toHaveLength(LOGO_SIZES.length);
    });

    test("borrar el medio de pago se lleva su logo de Storage", async () => {
      await db.delete(paymentMethods).where(inArray(paymentMethods.id, [b.id]));
      created.splice(created.indexOf(b.id), 1);
      await deleteFiles(toDelete);

      expect(await exists(fileKey(withFiles.logoKey, "thumb"))).toBe(false);
    });

    test("borrar uno del medio renumera al resto", async () => {
      // La renumeración de la acción, tal cual.
      await db.execute(sql`
        WITH ordenados AS (
          SELECT id, row_number() OVER (
                   ORDER BY sort_order, immutable_unaccent(lower(name))
                 ) - 1 AS n
            FROM payment_methods
        )
        UPDATE payment_methods p SET sort_order = o.n
          FROM ordenados o WHERE p.id = o.id AND p.sort_order <> o.n`);

      const after = (await positions()).map((f) => f.sortOrder);
      expect(after).toEqual(after.map((_, i) => i));
    });
  });
});
