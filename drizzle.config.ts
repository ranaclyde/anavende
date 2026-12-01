import { defineConfig } from "drizzle-kit";

import { isLocalStack, whereItPoints } from "./scripts/local-only.mts";

// drizzle-kit corre fuera de Next y no hereda las variables de .env.local.
try {
  process.loadEnvFile(".env.local");
} catch {
  // En CI y en el servidor las variables ya vienen del entorno.
}

const url = process.env.DATABASE_URL ?? "";

// `migrate`, `studio` y `push` escriben en la base que les toque. Producción
// se migra sola al desplegar (`scripts/migrate.mjs`, sin drizzle-kit), así
// que acá no hay motivo para apuntar afuera, y no hay escape. `generate` no
// se conecta, y pasa. `db:verify` solo lee y no usa este archivo: sigue
// pudiendo mirar producción por el túnel.
const WRITES = new Set(["migrate", "studio", "push"]);
const writes = process.argv.some((arg) => WRITES.has(arg));

if (writes && !isLocalStack(url)) {
  console.error(
    `✋ drizzle-kit solo corre contra el stack local, y DATABASE_URL apunta a ${
      url ? whereItPoints(url) : "nada"
    } (tiene que ser 127.0.0.1:54322).\n` +
      `   Producción se migra sola al desplegar. Si es local, revisá .env.local\n` +
      `   y que no haya un DATABASE_URL exportado en la terminal.`,
  );
  process.exit(1);
}

/**
 * Las migraciones generadas se revisan a mano antes de aplicarse: la base
 * tiene columnas generadas, índices parciales y CHECK (TECHNICAL-SPEC §18.2).
 */
export default defineConfig({
  dialect: "postgresql",
  schema: "./db/schema/index.ts",
  out: "./db/migrations",
  dbCredentials: {
    url,
  },
  casing: "snake_case",
  strict: true,
  verbose: true,
});
