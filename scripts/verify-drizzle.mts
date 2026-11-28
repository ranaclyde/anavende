/** El cliente de la aplicación se conecta y lee el esquema (`.env.local`). */
try {
  process.loadEnvFile(".env.local");
} catch {}
const { db } = await import("../db/index.ts");
const { sql } = await import("drizzle-orm");
const { userProfiles, products } = await import("../db/schema/index.ts");

const tables = await db.execute(
  sql`SELECT count(*)::int AS n FROM pg_tables WHERE schemaname = 'public'`,
);
console.log(`✅ Drizzle conectado — ${tables[0].n} tablas en public`);

const profiles = await db.select().from(userProfiles).limit(1);
const productRows = await db.select().from(products).limit(1);
console.log(
  `✅ Consulta tipada: user_profiles(${profiles.length}) products(${productRows.length})`,
);
process.exit(0);
