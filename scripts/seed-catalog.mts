/**
 * Catálogo de demostración para el stack local, con configuración y medios de
 * pago para que la tienda se pueda mirar entera. Las fotos pasan por la
 * canalización real (sharp y Storage).
 *
 *   npm run seed            # siembra
 *   npm run seed:clean    # borra lo que sembró, y nada más
 *
 * Los tests de configuración borran la fila de `site_settings`: después de
 * `npm test` hay que volver a sembrar.
 */
import sharp from "sharp";

process.loadEnvFile(".env.local");

// Escribe filas y sube archivos: contra producción entraría en el catálogo
// real. Se comprueban base y Storage, porque una no dice nada de la otra.
const { isLocalStackApi, isLocalStack, whereItPoints } =
  await import("./local-only.mts");

const baseUrl = process.env.DATABASE_URL ?? "";
const apiUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

if (!isLocalStack(baseUrl) || !isLocalStackApi(apiUrl)) {
  console.error(
    `✋ El seed escribe filas y sube archivos, y no está apuntando al stack local.\n` +
      `   base:    ${baseUrl ? whereItPoints(baseUrl) : "sin definir"}  (tiene que ser loopback:54322)\n` +
      `   storage: ${apiUrl ? whereItPoints(apiUrl, "") : "sin definir"}  (tiene que ser loopback:54321)\n\n` +
      `   Con el stack levantado (npm run dev:stack), .env.local tiene que\n` +
      `   tener los valores de \`npx supabase status\`. Contra producción esto\n` +
      `   entra en el catálogo real.\n`,
  );
  process.exit(1);
}

const postgres = (await import("postgres")).default;
const { publishVariantImage } = await import("../modules/media/upload.ts");
const { productKeys, logoKeys, publishLogo, deleteFiles } =
  await import("../modules/media/upload.ts");

const sql = postgres(baseUrl, { max: 1 });

/** Todo lo que siembra este script lleva este prefijo en el slug. */
const PREFIX = "demo-";

/** El residuo de los tests: `Producto <8 hex>`, `Marca …`, `Rubro …`. */
const TEST_RESIDUE = "^(producto|marca|rubro)-[0-9a-f]{8}$";

/**
 * Sin WhatsApp la ficha no tiene su acción, y ninguna migración escribe
 * `site_settings` (§5.9). El número es falso a propósito: si esto corriera
 * donde no debe, no le llegaría nada a nadie.
 */
const DEMO_SETTINGS = {
  whatsapp: "+5491100000000",
  email: "demo@anavende.invalid",
};

async function clean() {
  const products = await sql<{ id: string; slug: string }[]>`
    SELECT id, slug FROM products
     WHERE slug LIKE ${PREFIX + "%"} OR slug ~ ${TEST_RESIDUE}`;

  // Los archivos se leen ANTES del DELETE: la cascada se lleva variant_images
  // y con ella la única referencia a lo que hay en el bucket.
  for (const p of products) {
    const keys = await productKeys(p.id);
    if (keys.length) await deleteFiles(keys);
  }

  const deleted = {
    products: products.length,
    brands: 0,
    categories: 0,
    colors: 0,
    settings: 0,
    paymentMethods: 0,
  };

  // Los archivos primero, como con las fotos: la clave se va con la fila.
  const paymentRows = await sql<{ id: string }[]>`
    SELECT id FROM payment_methods WHERE description = ${DEMO_MARKER}`;

  for (const paymentMethod of paymentRows) {
    const keys = await logoKeys("medio-de-pago", paymentMethod.id);
    if (keys.length) await deleteFiles(keys);
  }

  if (paymentRows.length) {
    deleted.paymentMethods = (
      await sql`DELETE FROM payment_methods
                 WHERE id = ANY(${paymentRows.map((p) => p.id)}) RETURNING id`
    ).length;
  }

  if (products.length) {
    await sql`DELETE FROM products WHERE id = ANY(${products.map((p) => p.id)})`;
  }

  // Solo los que quedaron sin uso: un `Logitech` cargado a mano no se toca.
  const inUse = sql`SELECT 1 FROM products p WHERE p.brand_id = b.id`;
  deleted.brands = (
    await sql`DELETE FROM brands b
               WHERE (b.slug LIKE ${PREFIX + "%"} OR b.slug ~ ${TEST_RESIDUE})
                 AND NOT EXISTS (${inUse}) RETURNING b.id`
  ).length;
  deleted.categories = (
    await sql`DELETE FROM categories c
               WHERE (c.slug LIKE ${PREFIX + "%"} OR c.slug ~ ${TEST_RESIDUE})
                 AND NOT EXISTS (SELECT 1 FROM products p WHERE p.category_id = c.id)
               RETURNING c.id`
  ).length;
  deleted.colors = (
    await sql`DELETE FROM colors c
               WHERE c.slug LIKE ${PREFIX + "%"}
                 AND NOT EXISTS (SELECT 1 FROM product_variants v WHERE v.color_id = c.id)
               RETURNING c.id`
  ).length;

  // Solo si sigue siendo la del seed: si alguien la editó, no se toca.
  deleted.settings = (
    await sql`DELETE FROM site_settings
               WHERE id = 1
                 AND whatsapp_number = ${DEMO_SETTINGS.whatsapp}
                 AND admin_notification_email = ${DEMO_SETTINGS.email}
               RETURNING id`
  ).length;

  return deleted;
}

/** Solo si no hay: nunca pisa la configuración que alguien guardó. */
async function seedSettings() {
  const [row] = await sql<{ id: number }[]>`
    INSERT INTO site_settings (id, whatsapp_number, admin_notification_email)
    VALUES (1, ${DEMO_SETTINGS.whatsapp}, ${DEMO_SETTINGS.email})
    ON CONFLICT (id) DO NOTHING
    RETURNING id`;

  return { settings: Boolean(row) };
}

/** Una foto de relleno con el nombre escrito, en gris (DESIGN-REFERENCE §11). */
async function photo(title: string, subtitle: string, tone: number) {
  const lightness = 88 - (tone % 5) * 6;
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200">
      <rect width="1200" height="1200" fill="hsl(210 8% ${lightness}%)"/>
      <rect x="90" y="90" width="1020" height="1020" rx="48"
            fill="none" stroke="hsl(210 8% ${lightness - 12}%)" stroke-width="3"/>
      <text x="600" y="565" text-anchor="middle"
            font-family="Helvetica, Arial, sans-serif" font-size="74"
            font-weight="600" fill="hsl(210 10% 22%)">${escapeXml(title)}</text>
      <text x="600" y="665" text-anchor="middle"
            font-family="Helvetica, Arial, sans-serif" font-size="46"
            fill="hsl(210 8% 42%)">${escapeXml(subtitle)}</text>
    </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 88 }).toBuffer();
}

const escapeXml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Ocho destacadas a propósito: la home muestra siete (§7.1), y así el tope se
 * ve funcionar. Las no destacadas llenan «Más categorías».
 */
const CATEGORIES: { name: string; featured: boolean }[] = [
  { name: "Auriculares", featured: true },
  { name: "Cables", featured: true },
  { name: "Monitores", featured: true },
  { name: "Mouses", featured: true },
  { name: "Parlantes", featured: true },
  { name: "Sillas", featured: true },
  { name: "Teclados", featured: true },
  { name: "Webcams", featured: true },
  { name: "Adaptadores", featured: false },
  { name: "Alfombrillas", featured: false },
  { name: "Hubs USB", featured: false },
  { name: "Micrófonos", featured: false },
];

/**
 * La descripción marca las filas del seed: `--clean` solo se lleva las que
 * siguen diciendo esto. «Efectivo» va sin logo a propósito: la hilera de la
 * home (§7.1) tiene que saber dejarlo afuera.
 */
const DEMO_MARKER = "Cargado por el seed de demostración.";

const PAYMENT_METHODS: { name: string; hasLogo: boolean }[] = [
  { name: "Transferencia", hasLogo: true },
  { name: "Visa", hasLogo: true },
  { name: "Mastercard", hasLogo: true },
  { name: "Cabal", hasLogo: true },
  { name: "Efectivo", hasLogo: false },
];

type SeedVariant = { color: string | null; stock: number; photos?: number };

type SeedProduct = {
  name: string;
  brand: string;
  category: string;
  price: number;
  discount?: number;
  isFeatured?: boolean;
  isActive?: boolean;
  description?: string;
  ageDays?: number;
  variants: SeedVariant[];
};

/**
 * Los primeros nueve cubren un estado de la tienda cada uno; el resto es
 * volumen para que haya segunda página (24 por página, §10.2).
 */
const CATALOG: SeedProduct[] = [
  {
    // Descuento, destacado, varios colores y fotos: casi toda la ficha.
    name: "Teclado Mecánico K120",
    brand: "Logitech",
    category: "Teclados",
    price: 27500,
    discount: 3000,
    isFeatured: true,
    ageDays: 3,
    description:
      "Teclado **mecánico** de perfil bajo, con switches lineales.\n\n" +
      "## Qué trae\n\n- Cable USB-C desmontable\n- Apoya muñecas\n- Teclas *retroiluminadas*",
    variants: [
      { color: "Negro", stock: 8, photos: 3 },
      { color: "Blanco", stock: 3, photos: 3 },
    ],
  },
  {
    // SIN STOCK: la tarjeta tiene que seguir siendo clicable (RN-05).
    name: "Auricular H390",
    brand: "Logitech",
    category: "Auriculares",
    price: 18900,
    ageDays: 9,
    variants: [{ color: "Negro", stock: 0, photos: 1 }],
  },
  {
    // Sin fotos.
    name: "Cable USB-C a USB-C 2 m",
    brand: "Genérica",
    category: "Cables",
    price: 3200,
    ageDays: 11,
    variants: [{ color: null, stock: 14, photos: 0 }],
  },
  {
    // «Único», sin color: el otro camino de la ficha (RF-16).
    name: "Cable HDMI 2.1",
    brand: "Genérica",
    category: "Cables",
    price: 4500,
    ageDays: 6,
    description:
      "Soporta **8K a 60Hz** y 4K a 120Hz. Conector reforzado, 2 metros.",
    variants: [{ color: null, stock: 20, photos: 2 }],
  },
  {
    // El más caro, con el descuento más grande: mide el ancho del precio.
    name: "Teclado MX Keys",
    brand: "Logitech",
    category: "Teclados",
    price: 145000,
    discount: 15000,
    isFeatured: true,
    ageDays: 1,
    variants: [{ color: "Negro", stock: 2, photos: 3 }],
  },
  {
    // Un color agotado entre otros con stock: el selector tiene que tacharlo.
    name: "Mouse G203 Lightsync",
    brand: "Logitech",
    category: "Mouses",
    price: 12800,
    ageDays: 4,
    variants: [
      { color: "Negro", stock: 12, photos: 2 },
      { color: "Blanco", stock: 4, photos: 1 },
      { color: "Azul", stock: 0, photos: 1 },
    ],
  },
  {
    // Nombre con acento: «mecanico» tiene que encontrarlo.
    name: "Teclado Mecánico Kumara K552",
    brand: "Redragon",
    category: "Teclados",
    price: 21900,
    discount: 1900,
    isFeatured: true,
    ageDays: 5,
    variants: [{ color: "Negro", stock: 5, photos: 2 }],
  },
  {
    name: "Auricular Cloud II",
    brand: "HyperX",
    category: "Auriculares",
    price: 89900,
    discount: 9900,
    isFeatured: true,
    ageDays: 2,
    variants: [
      { color: "Rojo", stock: 3, photos: 2 },
      { color: "Negro", stock: 1, photos: 1 },
    ],
  },
  {
    // Inactivo: no aparece en la tienda y la ficha da 404.
    name: "Mouse Cobra Pro",
    brand: "Redragon",
    category: "Mouses",
    price: 34900,
    isActive: false,
    ageDays: 8,
    variants: [{ color: "Negro", stock: 6, photos: 1 }],
  },

  ...filler(),
];

function filler(): SeedProduct[] {
  const items: [string, string, string, number, number?][] = [
    ["Teclado G413 TKL", "Logitech", "Teclados", 62000],
    ["Teclado K380 Multidispositivo", "Logitech", "Teclados", 48500, 4500],
    ["Teclado Vara K552 RGB", "Redragon", "Teclados", 33900],
    ["Teclado Alloy Origins", "HyperX", "Teclados", 118000, 8000],
    ["Mouse G502 Hero", "Logitech", "Mouses", 74900, 5900],
    ["Mouse M170 Inalámbrico", "Logitech", "Mouses", 11200],
    ["Mouse Pulsefire Core", "HyperX", "Mouses", 39900],
    ["Mouse Storm Elite", "Redragon", "Mouses", 27400, 2400],
    ["Mouse M720 Triathlon", "Logitech", "Mouses", 68900],
    ["Auricular Zeus X", "Redragon", "Auriculares", 52900, 3900],
    ["Auricular Cloud Stinger", "HyperX", "Auriculares", 44900],
    ["Auricular G335", "Logitech", "Auriculares", 71500, 6500],
    ["Auricular Pandora H350", "Redragon", "Auriculares", 29900],
    ["Cable DisplayPort 1.4", "Genérica", "Cables", 6800],
    ["Cable USB-A a USB-C 1 m", "Genérica", "Cables", 2400],
    ["Cable de red Cat6 3 m", "Genérica", "Cables", 3900],
    ["Cable Thunderbolt 4", "Genérica", "Cables", 22900, 1900],

    // Cuatro por destacada: la fila de la home en escritorio es de cuatro.
    ["Monitor AOC 24 pulgadas", "AOC", "Monitores", 189000],
    ["Monitor AOC 27 Curvo", "AOC", "Monitores", 289000, 20000],
    ["Monitor Gamer 165 Hz", "AOC", "Monitores", 344000],
    ["Monitor Portátil 15,6", "AOC", "Monitores", 231000, 16000],
    ["Parlante Z120", "Logitech", "Parlantes", 15900],
    ["Parlante Z200", "Logitech", "Parlantes", 28400, 2400],
    ["Barra de Sonido Z337", "Logitech", "Parlantes", 96500],
    ["Parlante Bluetooth Compacto", "Genérica", "Parlantes", 19900],
    ["Silla Gamer Coeus", "Redragon", "Sillas", 289000, 25000],
    ["Silla Gamer Titán", "Redragon", "Sillas", 342000],
    ["Silla de Oficina Ergonómica", "Genérica", "Sillas", 198000],
    ["Silla Gamer Junior", "Redragon", "Sillas", 176000, 12000],
    ["Webcam C920 HD", "Logitech", "Webcams", 98700],
    ["Webcam C270", "Logitech", "Webcams", 42300],
    ["Webcam Brio 4K", "Logitech", "Webcams", 214000, 18000],
    ["Webcam con Aro de Luz", "Genérica", "Webcams", 37800],

    // Dos por categoría sin destacar: «Más categorías» muestra solo nombres.
    ["Adaptador USB-C a HDMI", "Genérica", "Adaptadores", 12400],
    ["Adaptador Jack 3,5 a USB", "Genérica", "Adaptadores", 6900],
    ["Alfombrilla Fury S", "HyperX", "Alfombrillas", 14300],
    ["Alfombrilla XL con Bordes", "HyperX", "Alfombrillas", 21700, 1700],
    ["Hub USB de 4 Puertos", "Genérica", "Hubs USB", 9800],
    ["Hub USB-C 7 en 1", "Genérica", "Hubs USB", 34500, 2500],
    ["Micrófono SoloCast", "HyperX", "Micrófonos", 78900],
    ["Micrófono QuadCast", "HyperX", "Micrófonos", 164000, 14000],
  ];

  return items.map(([name, brand, category, price, discount], i) => ({
    name,
    brand,
    category,
    price,
    discount,
    ageDays: 12 + i,
    variants: [
      {
        color: i % 3 === 0 ? "Negro" : i % 3 === 1 ? "Blanco" : null,
        stock: [7, 15, 2, 30, 4][i % 5],
        photos: 1,
      },
    ],
  }));
}

const slug = (s: string) =>
  PREFIX +
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

async function idFor(
  table: "brands" | "categories" | "colors",
  name: string,
  extra: Record<string, unknown> = {},
) {
  const existing = await sql<{ id: string }[]>`
    SELECT id FROM ${sql(table)} WHERE lower(name) = lower(${name})`;
  if (existing.length) return existing[0].id;

  const row = { name, slug: slug(name), ...extra };
  const [created] = await sql<{ id: string }[]>`
    INSERT INTO ${sql(table)} ${sql(row)} RETURNING id`;
  return created.id;
}

async function seed() {
  const colorIds: Record<string, string> = {};
  for (const [name, hex] of [
    ["Negro", "#1c1e21"],
    ["Blanco", "#f4f5f6"],
    ["Rojo", "#8f2b2b"],
    ["Azul", "#26456e"],
  ] as const) {
    colorIds[name] = await idFor("colors", name, { hex_code: hex });
  }

  const brandIds: Record<string, string> = {};
  const categoryIds: Record<string, string> = {};
  let n = 0;

  for (const s of CATALOG) {
    brandIds[s.brand] ??= await idFor("brands", s.brand);
    categoryIds[s.category] ??= await idFor("categories", s.category);

    const [p] = await sql<{ id: string }[]>`
      INSERT INTO products (name, slug, description, brand_id, category_id,
                            price, discount, is_featured, is_active, created_at)
      VALUES (${s.name}, ${slug(s.name)}, ${s.description ?? ""},
              ${brandIds[s.brand]}, ${categoryIds[s.category]},
              ${s.price.toFixed(2)}, ${(s.discount ?? 0).toFixed(2)},
              ${s.isFeatured ?? false}, ${s.isActive ?? true},
              now() - make_interval(days => ${s.ageDays ?? 0}))
      RETURNING id`;

    for (const v of s.variants) {
      const [variant] = await sql<{ id: string }[]>`
        INSERT INTO product_variants (product_id, color_id, stock_total)
        VALUES (${p.id}, ${v.color ? colorIds[v.color] : null}, ${v.stock})
        RETURNING id`;

      for (let i = 0; i < (v.photos ?? 0); i++) {
        await publishVariantImage({
          productId: p.id,
          variantId: variant.id,
          file: await photo(s.name, v.color ?? "Único", n + i),
          altText: `${s.name} ${s.brand}${v.color ? `, ${v.color.toLowerCase()}` : ""}`,
        });
      }
    }

    n++;
    process.stdout.write(`\r   ${n}/${CATALOG.length} productos…`);
  }
  process.stdout.write("\r".padEnd(40) + "\r");
  return n;
}

/** Un logo inventado, horizontal como los de verdad. */
async function paymentLogo(name: string, tone: number) {
  const hue = (tone * 67) % 360;
  // Casi sin margen: en la home termina en una caja de 96×48.
  const width = 600;
  const height = 200;
  const fontSize = Math.min(
    64,
    Math.floor((width - 150) / (name.length * 0.52)),
  );
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <rect width="${width}" height="${height}" rx="28" fill="#ffffff"/>
      <rect x="6" y="6" width="${width - 12}" height="${height - 12}" rx="24"
            fill="hsl(${hue} 55% 96%)" stroke="hsl(${hue} 45% 72%)"
            stroke-width="3"/>
      <circle cx="82" cy="100" r="36" fill="hsl(${hue} 62% 48%)"/>
      <text x="140" y="120" font-family="Helvetica, Arial, sans-serif"
            font-size="${fontSize}" font-weight="700"
            fill="hsl(${hue} 55% 30%)">${escapeXml(name)}</text>
    </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/**
 * Solo los que falten por nombre, al final de la lista: no duplica ni
 * reordena los que alguien cargó desde el panel.
 */
async function seedPaymentMethods() {
  let created = 0;
  let logos = 0;

  for (const method of PAYMENT_METHODS) {
    const [existing] = await sql<{ id: string }[]>`
      SELECT id FROM payment_methods WHERE lower(name) = lower(${method.name})`;
    if (existing) continue;

    const [row] = await sql<{ id: string }[]>`
      INSERT INTO payment_methods (name, description, sort_order)
      VALUES (${method.name}, ${DEMO_MARKER},
              (SELECT coalesce(max(sort_order), -1) + 1 FROM payment_methods))
      RETURNING id`;
    created++;

    if (method.hasLogo) {
      await publishLogo({
        target: "medio-de-pago",
        id: row.id,
        file: await paymentLogo(method.name, created + 2),
      });
      logos++;
    }
  }

  return { paymentMethods: created, logos };
}

const mode = process.argv[2] === "--clean" ? "clean" : "seed";

if (mode === "clean") {
  const b = await clean();
  console.log(
    `Borrados: ${b.products} productos, ${b.brands} marcas, ` +
      `${b.categories} categorías, ${b.colors} colores, ` +
      `${b.paymentMethods} medios de pago` +
      `${b.settings ? " y la configuración de demostración" : ""}.`,
  );
} else {
  const previous = await clean();
  if (previous.products) {
    console.log(`Limpieza previa: ${previous.products} productos.`);
  }
  const count = await seed();
  const settingsResult = await seedSettings();

  // En los dos sentidos: una categoría que dejó de estar destacada se apaga.
  await sql`
    UPDATE categories SET is_featured = true
     WHERE lower(name) = ANY(${CATEGORIES.filter((c) => c.featured).map((c) => c.name.toLowerCase())})`;
  await sql`
    UPDATE categories SET is_featured = false
     WHERE lower(name) = ANY(${CATEGORIES.filter((c) => !c.featured).map((c) => c.name.toLowerCase())})`;

  const paymentResult = await seedPaymentMethods();

  const [{ n: imageCount }] = await sql<
    { n: string }[]
  >`SELECT count(*)::text AS n FROM variant_images`;
  console.log(
    `Sembrados ${count} productos con ${imageCount} imágenes.\n` +
      (paymentResult.paymentMethods
        ? `Medios de pago: ${paymentResult.paymentMethods} nuevos, ${paymentResult.logos} con logo.\n`
        : `Medios de pago: ya estaban todos, no se tocó ninguno.\n`) +
      (settingsResult.settings
        ? `Configuración de demostración escrita: WhatsApp ${DEMO_SETTINGS.whatsapp}.\n`
        : `Configuración: ya había una, no se tocó.\n`) +
      `Para verlos:  npm run dev  →  http://localhost:3000\n` +
      `Para borrarlos:  npm run seed:clean`,
  );
}

await sql.end();
