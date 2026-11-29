/**
 * Borra las cuentas que nunca confirmaron el email (TECHNICAL-SPEC §16) y
 * libera ese email. Corre como tarea programada de Coolify, adentro del
 * contenedor de la tienda, contra la base de producción:
 * `node scripts/clean-accounts.mjs`.
 *
 * BORRA de `auth.users`, con cascada a perfil, carrito, direcciones y
 * favoritos. No toca las invitadas desde el panel (`invited_at`) ni las que
 * tienen órdenes. El log dice cuántas, nunca cuáles: son emails de personas.
 */
import { pathToFileURL } from "node:url";

import postgres from "postgres";

const GRACE_HOURS = 48;

/**
 * @param {import("postgres").Sql} sql
 * @param {{ hours?: number }} [options]
 * @returns {Promise<number>} cuántas cuentas borró
 */
export async function cleanUnverifiedAccounts(
  sql,
  { hours = GRACE_HOURS } = {},
) {
  const deleted = await sql`
    DELETE FROM auth.users u
     WHERE u.email_confirmed_at IS NULL
       AND u.invited_at IS NULL
       AND u.created_at < now() - make_interval(hours => ${hours})
       AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.user_id = u.id)
    RETURNING u.id`;
  return deleted.length;
}

export async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("[limpiar-cuentas] Falta DATABASE_URL.");
    process.exit(1);
  }

  const sql = postgres(url, { max: 1 });
  try {
    const n = await cleanUnverifiedAccounts(sql);
    console.log(
      `[limpiar-cuentas] ${n} cuenta(s) sin verificar de más de ${GRACE_HOURS} horas borrada(s).`,
    );
  } catch (e) {
    console.error("[limpiar-cuentas] Falló:", e);
    process.exitCode = 1;
  } finally {
    await sql.end();
  }
}

// Solo cuando se corre como programa, no cuando lo importa un test.
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await main();
}
