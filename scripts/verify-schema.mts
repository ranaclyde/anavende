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

/**
 * Por nombre y no por cantidad: una aserción que cuenta envejece, y no dice
 * cuál falta ni cuál sobra.
 */
const byName = (
  what: string,
  plural: string,
  found: string[],
  expected: string[],
) => {
  for (const name of expected) ok(found.includes(name), `${what} ${name}`);
  const extra = found.filter((name) => !expected.includes(name));
  ok(
    extra.length === 0,
    `No hay ${plural} de más${extra.length ? `: ${extra.join(", ")}` : ""}`,
  );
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

const enums = await sql<{ typname: string; labels: string[] }[]>`
  SELECT t.typname, array_agg(e.enumlabel::text ORDER BY e.enumsortorder) AS labels
  FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid
  WHERE t.typnamespace = 'public'::regnamespace
  GROUP BY 1 ORDER BY 1`;
const EXPECTED_ENUMS: Record<string, string[]> = {
  order_origin: ["web", "manual"],
  order_status: ["activa", "finalizada", "cancelada"],
  return_status: ["registrada", "anulada"],
  stock_movement_type: [
    "ajuste",
    "reserva",
    "liberacion",
    "venta",
    "devolucion",
  ],
};
byName(
  "Enum de §5.2",
  "enums",
  enums.map((e) => e.typname),
  Object.keys(EXPECTED_ENUMS),
);
for (const { typname, labels } of enums) {
  const expected = EXPECTED_ENUMS[typname];
  if (!expected) continue;
  ok(
    labels.join(",") === expected.join(","),
    `${typname}: ${labels.join(", ")}${labels.join(",") === expected.join(",") ? "" : ` — se esperaba ${expected.join(", ")}`}`,
  );
}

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

byName("Columna generada", "columnas generadas", gen, [
  "order_items.subtotal",
  "products.description_text",
  "products.final_price",
  "user_profiles.full_name",
]);

const [authFk] = await sql<{ target: string }[]>`
  SELECT confrelid::regclass::text AS target FROM pg_constraint
  WHERE conname = 'user_profiles_id_auth_users_fk'`;
ok(
  authFk?.target === "auth.users",
  `user_profiles.id referencia ${authFk?.target ?? "nada"}`,
);

// Por el método de acceso: `LIKE '%gin%'` también agarraba un índice común
// sobre una columna como `origin`.
const ginIndexes = (
  await sql<{ indexname: string }[]>`
    SELECT indexname FROM pg_indexes
    WHERE schemaname = 'public' AND indexdef LIKE '% USING gin %' ORDER BY 1`
).map((i) => i.indexname);
byName("Índice GIN de búsqueda", "índices GIN", ginIndexes, [
  "brands_name_trgm_idx",
  "products_description_trgm_idx",
  "products_name_trgm_idx",
]);

const partialIndexes = (
  await sql<{ indexname: string }[]>`
    SELECT indexname FROM pg_indexes
    WHERE schemaname = 'public' AND indexdef LIKE '%WHERE%' ORDER BY 1`
).map((i) => i.indexname);
byName("Índice parcial", "índices parciales", partialIndexes, [
  "one_default_address_per_user",
  "orders_idempotency_key_idx",
  "products_active_brand_idx",
  "products_active_category_idx",
  "products_created_idx",
  "products_final_price_idx",
  "variant_secondary_color_idx",
]);

await sql.end();
console.log(
  failures ? `\n${failures} comprobación(es) fallaron.` : "\nTodo en orden.",
);
process.exit(failures ? 1 : 0);
