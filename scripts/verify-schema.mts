/**
 * Comprueba que la base tenga lo que TECHNICAL-SPEC §5 declara. Solo lee:
 * sirve también contra producción por el túnel SSH.
 *   DATABASE_URL=... npm run db:verify
 */
import postgres from "postgres";

try {
  process.loadEnvFile(".env.local");
} catch {
  // En CI y en el servidor las variables ya vienen del entorno.
}

const EXPECTED_TABLES = [
  "addresses",
  "brands",
  "cart_items",
  "carts",
  "categories",
  "category_relations",
  "colors",
  "favorites",
  "legal_pages",
  "order_items",
  "order_status_history",
  "orders",
  "payment_methods",
  "product_variants",
  "products",
  "return_items",
  "returns",
  "site_settings",
  "stock_movements",
  "user_profiles",
  "user_status_history",
  "variant_images",
  "payment_promotions",
  "watermark_images",
  "watermark_layers",
  "watermark_settings",
];

const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
let failures = 0;
const ok = (b: boolean, msg: string) => {
  if (!b) failures++;
  console.log(`${b ? "✅" : "❌"} ${msg}`);
};

const tables = (
  await sql<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '__drizzle_migrations'
    ORDER BY 1`
).map((t) => t.tablename);

const missing = EXPECTED_TABLES.filter((t) => !tables.includes(t));
ok(
  missing.length === 0,
  `Tablas de §5: ${tables.length} presentes${missing.length ? ` — FALTAN: ${missing.join(", ")}` : ""}`,
);

const enums = await sql<{ typname: string; n: number }[]>`
  SELECT t.typname, count(e.enumlabel)::int AS n
  FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid
  WHERE t.typnamespace = 'public'::regnamespace
  GROUP BY 1 ORDER BY 1`;
ok(
  enums.length === 4,
  `Enums de §5.2: ${enums.map((e) => `${e.typname}(${e.n})`).join(", ")}`,
);

const ext = (
  await sql<{ extname: string }[]>`
    SELECT extname FROM pg_extension WHERE extname IN ('pg_trgm', 'unaccent')`
).map((e) => e.extname);
ok(ext.length === 2, `Extensiones: ${ext.join(", ") || "ninguna"}`);

const fn = await sql<{ provolatile: string }[]>`
  SELECT provolatile FROM pg_proc WHERE proname = 'immutable_unaccent'`;
ok(
  fn[0]?.provolatile === "i",
  `immutable_unaccent presente e IMMUTABLE (hace falta para el índice de expresión)`,
);

// Similitud real sobre texto con acentos (§5.10).
const [sim] = await sql<
  { with_accent: number; without_accent: number; typo: number }[]
>`
  SELECT
    similarity(immutable_unaccent(lower('Teclado Mecánico')), immutable_unaccent(lower('mecanico')))::float AS with_accent,
    similarity(immutable_unaccent(lower('Teclado Mecanico')), immutable_unaccent(lower('mecanico')))::float AS without_accent,
    similarity(immutable_unaccent(lower('Logitech')), immutable_unaccent(lower('lojitech')))::float AS typo`;
ok(
  sim.with_accent === sim.without_accent && sim.with_accent > 0.4,
  `«mecanico» encuentra «Mecánico» — con acento ${sim.with_accent.toFixed(3)}, sin acento ${sim.without_accent.toFixed(3)} (iguales: el acento no cambia el resultado)`,
);
ok(
  sim.typo > 0.4,
  `«lojitech» se parece a «Logitech» — similitud ${sim.typo.toFixed(3)}`,
);

const checks = (
  await sql<{ conname: string }[]>`
    SELECT conname FROM pg_constraint
    WHERE contype = 'c' AND connamespace = 'public'::regnamespace ORDER BY 1`
).map((c) => c.conname);
for (const c of [
  "ban_has_reason",
  "closure_has_reason",
  "closed_was_requested",
  "discount_valid",
  "reserved_within_total",
  "web_order_has_user",
  "singleton",
]) {
  ok(checks.includes(c), `CHECK ${c}`);
}

const gen = (
  await sql<{ table_name: string; column_name: string }[]>`
    SELECT table_name, column_name FROM information_schema.columns
    WHERE is_generated = 'ALWAYS' AND table_schema = 'public' ORDER BY 1, 2`
).map((g) => `${g.table_name}.${g.column_name}`);

// Por nombre y no por cantidad: así dice cuál falta.
for (const column of [
  "order_items.subtotal",
  "products.description_text",
  "products.final_price",
  "user_profiles.full_name",
]) {
  ok(gen.includes(column), `Columna generada ${column}`);
}
ok(gen.length === 4, `No hay columnas generadas de más: ${gen.join(", ")}`);

const [authFk] = await sql<{ target: string }[]>`
  SELECT confrelid::regclass::text AS target FROM pg_constraint
  WHERE conname = 'user_profiles_id_auth_users_fk'`;
ok(
  authFk?.target === "auth.users",
  `user_profiles.id referencia ${authFk?.target ?? "nada"}`,
);

const gin = await sql<{ indexname: string }[]>`
  SELECT indexname FROM pg_indexes
  WHERE schemaname = 'public' AND indexdef LIKE '%gin%' ORDER BY 1`;
ok(gin.length === 3, `Índices GIN de búsqueda: ${gin.length}`);

const partialIndexes = (
  await sql<{ indexname: string }[]>`
    SELECT indexname FROM pg_indexes
    WHERE schemaname = 'public' AND indexdef LIKE '%WHERE%' ORDER BY 1`
).map((i) => i.indexname);

for (const index of [
  "one_default_address_per_user",
  "orders_idempotency_key_idx",
  "products_active_brand_idx",
  "products_active_category_idx",
  "products_created_idx",
  "products_final_price_idx",
  "variant_secondary_color_idx",
]) {
  ok(partialIndexes.includes(index), `Índice parcial ${index}`);
}
ok(
  partialIndexes.length === 7,
  `No hay índices parciales de más: ${partialIndexes.join(", ")}`,
);

await sql.end();
console.log(
  failures ? `\n${failures} comprobación(es) fallaron.` : "\nTodo en orden.",
);
process.exit(failures ? 1 : 0);
