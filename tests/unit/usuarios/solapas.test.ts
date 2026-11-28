import { sql } from "drizzle-orm";
import { afterEach, describe, expect, test } from "vitest";

import { db } from "@/db";
import { limpiarCompradores, unComprador } from "@/tests/apoyo/compradores";

/**
 * Las solapas de estado del listado de usuarios — RF-26, RF-34 · DR §6.9.
 * `countByStatus` (con `FILTER`) y `condiciones()` (con `WHERE`) repiten las
 * mismas condiciones: si se separan, la solapa dice 3 y la tabla trae 2.
 */

const { countByStatus, listUsers } =
  await import("@/modules/users/admin/queries");
const { EMPTY_FILTERS, hasFilters, withoutFilters, filtersUrl } =
  await import("@/modules/users/admin/filters");

afterEach(limpiarCompradores);

/** Cuántos de los recién creados trae cada solapa, sin contar los de antes. */
async function filas(estado: (typeof EMPTY_FILTERS)["status"], ids: string[]) {
  const { users } = await listUsers({ ...EMPTY_FILTERS, status: estado });
  return users.filter((u) => ids.includes(u.id)).length;
}

describe("contarPorEstado (§6.9)", () => {
  test("devuelve los cinco estados, y «todos» es el total de la tabla", async () => {
    const conteo = await countByStatus();
    const [{ total }] = await db.execute<{ total: number }>(
      sql`SELECT count(*)::int AS total FROM user_profiles`,
    );

    expect(Object.keys(conteo).sort()).toEqual([
      "activos",
      "baja-pedida",
      "bloqueados",
      "dados-de-baja",
      "todos",
    ]);
    expect(conteo.todos).toBe(total);
  });

  test("cada número es el que el listado de esa solapa va a mostrar", async () => {
    // Toda baja ejecutada tuvo que pedirse antes (`closed_was_requested`),
    // así que no hay forma de crear una cerrada sin pedido.
    // Una cuenta sin nada: tiene que caer en «activas» y en «todas».
    await unComprador();
    const bloqueado = await unComprador();
    const pidioLaBaja = await unComprador();
    const deBaja = await unComprador();

    await db.execute(
      sql`UPDATE user_profiles SET is_banned = true, ban_reason = 'prueba' WHERE id = ${bloqueado.userId}`,
    );
    await db.execute(sql`
      UPDATE user_profiles
         SET closure_requested_at = now(), closure_reason = 'prueba'
       WHERE id = ${pidioLaBaja.userId}`);
    await db.execute(sql`
      UPDATE user_profiles
         SET closure_requested_at = now(), closure_reason = 'prueba',
             closed_at = now()
       WHERE id = ${deBaja.userId}`);

    // No se comparan números absolutos: la base de pruebas tiene cuentas de
    // otros archivos.
    const conteo = await countByStatus();

    for (const estado of [
      "todos",
      "activos",
      "bloqueados",
      "baja-pedida",
      "dados-de-baja",
    ] as const) {
      const { total } = await listUsers({ ...EMPTY_FILTERS, status: estado });
      expect(
        conteo[estado],
        `la solapa «${estado}» dice ${conteo[estado]} y el listado trae ${total}`,
      ).toBe(total);
    }
  });

  test("los cinco no suman el total: se pisan, y está bien", async () => {
    const doble = await unComprador();
    await db.execute(sql`
      UPDATE user_profiles
         SET is_banned = true, ban_reason = 'prueba',
             closure_requested_at = now(),
             closure_reason = 'prueba'
       WHERE id = ${doble.userId}`);

    const conteo = await countByStatus();
    const ids = [doble.userId];

    // La misma cuenta aparece en «bloqueadas» y en «baja pedida»: son dos
    // filtros y no una partición.
    expect(await filas("bloqueados", ids)).toBe(1);
    expect(await filas("baja-pedida", ids)).toBe(1);
    // Y no está entre las activas: el bloqueo la saca.
    expect(await filas("activos", ids)).toBe(0);
    expect(
      conteo.activos +
        conteo.bloqueados +
        conteo["baja-pedida"] +
        conteo["dados-de-baja"],
    ).toBeGreaterThan(conteo.todos - 1);
  });

  test("la baja pedida NO saca a la cuenta de «activas» (RF-34)", async () => {
    // La cuenta sigue entrando, en solo lectura, hasta que la baja se
    // ejecuta: por eso «baja pedida» es trabajo por hacer y no un estado.
    const pide = await unComprador();
    await db.execute(sql`
      UPDATE user_profiles
         SET closure_requested_at = now(), closure_reason = 'prueba'
       WHERE id = ${pide.userId}`);

    const ids = [pide.userId];
    expect(await filas("activos", ids)).toBe(1);
    expect(await filas("baja-pedida", ids)).toBe(1);
  });

  test("ejecutada la baja, sale de «activas» y entra en «dadas de baja»", async () => {
    const baja = await unComprador();
    await db.execute(sql`
      UPDATE user_profiles
         SET closure_requested_at = now(), closure_reason = 'prueba',
             closed_at = now()
       WHERE id = ${baja.userId}`);

    const ids = [baja.userId];
    expect(await filas("activos", ids)).toBe(0);
    expect(await filas("dados-de-baja", ids)).toBe(1);
    // Y deja de contar como baja pedida: ya no hay nada que hacer con ella.
    expect(await filas("baja-pedida", ids)).toBe(0);
  });
});

describe("el estado dejó de ser un filtro que se limpia", () => {
  test("estar parada en una solapa no enciende «Limpiar todo»", () => {
    // La solapa dice dónde se está parada: limpiar los filtros no tiene por
    // qué mover a nadie de pantalla.
    expect(hasFilters({ ...EMPTY_FILTERS, status: "bloqueados" })).toBe(false);
    expect(hasFilters({ ...EMPTY_FILTERS, q: "ana" })).toBe(true);
    expect(hasFilters({ ...EMPTY_FILTERS, role: "admin" })).toBe(true);
  });

  test("«Limpiar todo» conserva la solapa y borra lo demás", () => {
    const limpio = withoutFilters({
      q: "ana",
      role: "admin",
      status: "baja-pedida",
      page: 3,
    });
    expect(limpio).toEqual({
      q: "",
      role: "todos",
      status: "baja-pedida",
      page: 1,
    });
  });

  test("el enlace de cada solapa conserva la búsqueda y vuelve a la 1", () => {
    const url = filtersUrl({
      q: "ana",
      role: "admin",
      status: "bloqueados",
      page: 1,
    });
    expect(url).toBe("/admin/usuarios?q=ana&rol=admin&estado=bloqueados");
    expect(filtersUrl(EMPTY_FILTERS)).toBe("/admin/usuarios");
  });
});
