import { randomUUID } from "node:crypto";

import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";

/**
 * Los datos del test de aislamiento (TS §17.2 caso 6). Dos compradores con
 * cuenta real en GoTrue y **lo mismo**: dos direcciones, un pedido activo y
 * el producto compartido en carrito y favoritos. B tiene además un producto
 * que A no tiene, para mirar que no aparece en las pantallas de A.
 *
 * Sin `@/db`: ese módulo lleva `server-only` y esto corre en Playwright.
 */

export type Product = { productId: string; variantId: string; name: string };

export type Customer = {
  userId: string;
  email: string;
  password: string;
  /** La primera es la predeterminada. */
  addresses: [string, string];
  order: { id: string; orderNumber: number };
};

export type Scenario = {
  a: Customer;
  b: Customer;
  shared: Product;
  onlyB: Product;
};

const sql = postgres(process.env.DATABASE_URL!, { max: 2 });

const auth = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } },
).auth.admin;

const created = {
  users: [] as string[],
  products: [] as string[],
  brands: [] as string[],
  categories: [] as string[],
};

async function createProduct(name: string, reserved: number): Promise<Product> {
  const suffix = randomUUID().slice(0, 8);

  const [brand] = await sql<{ id: string }[]>`
    INSERT INTO brands (name, slug)
    VALUES (${`Marca ${suffix}`}, ${`marca-${suffix}`}) RETURNING id`;
  created.brands.push(brand.id);

  const [category] = await sql<{ id: string }[]>`
    INSERT INTO categories (name, slug)
    VALUES (${`Rubro ${suffix}`}, ${`rubro-${suffix}`}) RETURNING id`;
  created.categories.push(category.id);

  const [product] = await sql<{ id: string }[]>`
    INSERT INTO products (name, slug, brand_id, category_id, price)
    VALUES (${name}, ${`aislamiento-${suffix}`}, ${brand.id}, ${category.id},
            '1000.00')
    RETURNING id`;
  created.products.push(product.id);

  const [variant] = await sql<{ id: string }[]>`
    INSERT INTO product_variants (product_id, stock_total, reserved_stock)
    VALUES (${product.id}, 10, ${reserved}) RETURNING id`;

  return { productId: product.id, variantId: variant.id, name };
}

async function createCustomer(
  name: string,
  shared: Product,
): Promise<Customer> {
  const suffix = randomUUID().slice(0, 8);
  const email = `aislamiento-${name.toLowerCase()}-${suffix}@ejemplo.test`;
  const password = `Prueba-${randomUUID()}`;

  const { data, error } = await auth.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw error;
  const userId = data.user.id;
  created.users.push(userId);

  await sql`
    INSERT INTO user_profiles (id, first_name, last_name, email, phone)
    VALUES (${userId}, ${`Compradora ${name}`}, ${suffix}, ${email},
            '+5491155550000')`;

  const addresses: string[] = [];
  for (const [label, isDefault] of [
    ["Casa", true],
    ["Trabajo", false],
  ] as const) {
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO addresses
        (user_id, label, recipient_name, phone, street, number,
         city, province, postal_code, is_default)
      VALUES
        (${userId}, ${label}, ${`Compradora ${name}`}, '+5491155550000',
         'Av. Siempreviva', '742', 'Viedma', 'Río Negro', '8500',
         ${isDefault})
      RETURNING id`;
    addresses.push(row.id);
  }

  const [order] = await sql<{ id: string; orderNumber: number }[]>`
    INSERT INTO orders
      (user_id, origin, status, customer_name, customer_email, customer_phone,
       total)
    VALUES
      (${userId}, 'web', 'activa', ${`Compradora ${name}`}, ${email},
       '+5491155550000', '1000.00')
    RETURNING id, order_number AS "orderNumber"`;
  await sql`
    INSERT INTO order_items
      (order_id, variant_id, product_name, brand_name, unit_price, quantity)
    VALUES
      (${order.id}, ${shared.variantId}, ${shared.name},
       'Marca de prueba', '1000.00', 1)`;
  await sql`
    INSERT INTO order_status_history (order_id, from_status, to_status)
    VALUES (${order.id}, NULL, 'activa')`;

  const [cart] = await sql<{ id: string }[]>`
    INSERT INTO carts (user_id) VALUES (${userId}) RETURNING id`;
  await sql`
    INSERT INTO cart_items (cart_id, variant_id, quantity, last_seen_price)
    VALUES (${cart.id}, ${shared.variantId}, 1, '1000.00')`;
  await sql`
    INSERT INTO favorites (user_id, product_id)
    VALUES (${userId}, ${shared.productId})`;

  return {
    userId,
    email,
    password,
    addresses: addresses as [string, string],
    order,
  };
}

export async function buildScenario(): Promise<Scenario> {
  const tag = randomUUID().slice(0, 6);
  // Reservado 2: un pedido activo de cada uno. Cancelar el de A libera uno.
  const shared = await createProduct(`Compartido ${tag}`, 2);
  const onlyB = await createProduct(`Solo de B ${tag}`, 0);

  const a = await createCustomer("A", shared);
  const b = await createCustomer("B", shared);

  const [cartOfB] = await sql<{ id: string }[]>`
    SELECT id FROM carts WHERE user_id = ${b.userId}`;
  await sql`
    INSERT INTO cart_items (cart_id, variant_id, quantity, last_seen_price)
    VALUES (${cartOfB.id}, ${onlyB.variantId}, 1, '1000.00')`;
  await sql`
    INSERT INTO favorites (user_id, product_id)
    VALUES (${b.userId}, ${onlyB.productId})`;

  return { a, b, shared, onlyB };
}

/**
 * Las órdenes antes que las cuentas, por el CHECK `web_order_has_user`.
 * Borrar la cuenta en GoTrue se lleva en cascada el resto.
 */
export async function teardownScenario(): Promise<void> {
  for (const id of created.users.splice(0)) {
    await sql`DELETE FROM orders WHERE user_id = ${id}`;
    const { error } = await auth.deleteUser(id);
    if (error) throw error;
  }
  for (const id of created.products.splice(0)) {
    await sql`DELETE FROM products WHERE id = ${id}`;
  }
  for (const id of created.brands.splice(0)) {
    await sql`DELETE FROM brands WHERE id = ${id}`;
  }
  for (const id of created.categories.splice(0)) {
    await sql`DELETE FROM categories WHERE id = ${id}`;
  }
  await sql.end();
}

export async function readAddress(id: string) {
  const [row] = await sql`
    SELECT label, recipient_name, street, number, city, is_default, deleted_at
      FROM addresses WHERE id = ${id}`;
  return row;
}

export async function readOrderStatus(id: string): Promise<string> {
  const [row] = await sql<{ status: string }[]>`
    SELECT status FROM orders WHERE id = ${id}`;
  return row.status;
}

export async function readCartVariants(userId: string): Promise<string[]> {
  const rows = await sql<{ variant_id: string }[]>`
    SELECT i.variant_id FROM cart_items i
      JOIN carts c ON c.id = i.cart_id
     WHERE c.user_id = ${userId}`;
  return rows.map((f) => f.variant_id);
}

/** Para volver a tener algo que comprar después de vaciar el carrito. */
export async function putInCart(userId: string, variantId: string) {
  await sql`
    INSERT INTO cart_items (cart_id, variant_id, quantity, last_seen_price)
    SELECT id, ${variantId}, 1, '1000.00' FROM carts WHERE user_id = ${userId}`;
}

/** Las órdenes de alguien, con a nombre de quién va el envío. */
export async function readOrdersOf(
  userId: string,
): Promise<{ id: string; recipient: string | null }[]> {
  const rows = await sql<{ id: string; recipient: string | null }[]>`
    SELECT id, shipping_address->>'recipientName' AS recipient
      FROM orders WHERE user_id = ${userId} ORDER BY created_at`;
  return [...rows];
}

export async function readFavoriteProducts(userId: string): Promise<string[]> {
  const rows = await sql<{ product_id: string }[]>`
    SELECT product_id FROM favorites WHERE user_id = ${userId}`;
  return rows.map((f) => f.product_id);
}
