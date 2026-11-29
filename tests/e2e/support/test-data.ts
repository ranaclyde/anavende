import { randomUUID } from "node:crypto";

import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";
import sharp from "sharp";

/**
 * Cada archivo de `tests/e2e` arma sus datos y los borra al terminar: los E2E
 * corren contra la base que lee `next dev`.
 *
 * **Es una fábrica y no un módulo con la conexión arriba**: los archivos
 * corren en el mismo proceso (`workers: 1`) y comparten los módulos, así que
 * el primero que cerrara la conexión se la cerraría también al siguiente.
 *
 * Sin `@/db`: ese módulo lleva `server-only` y esto corre en Playwright.
 */

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

export const auth = supabase.auth.admin;

const bucket = supabase.storage.from(process.env.SUPABASE_STORAGE_BUCKET!);

export type Color = { id: string; name: string; slug: string };

export type Variant = { id: string; color: Color };

export type TestProduct = {
  id: string;
  name: string;
  slug: string;
  brand: string;
  variants: Variant[];
};

export type Account = {
  id: string;
  email: string;
  password: string;
  name: string;
};

export type Order = { id: string; orderNumber: number };

/** Una palabra que no está en ningún otro producto: se busca por ella. */
export function suffix(): string {
  return randomUUID().replaceAll("-", "").slice(0, 8);
}

export function testData() {
  const sql = postgres(process.env.DATABASE_URL!, { max: 2 });

  const created = {
    users: [] as string[],
    products: [] as string[],
    brands: [] as string[],
    categories: [] as string[],
    colors: [] as string[],
    paymentMethods: [] as { id: string; file: string | null }[],
  };
  let originalNotificationEmail: string | null = null;

  async function createBrand(name: string): Promise<string> {
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO brands (name, slug)
      VALUES (${name}, ${`marca-${suffix()}`}) RETURNING id`;
    created.brands.push(row.id);
    return row.id;
  }

  async function createCategory(name: string): Promise<string> {
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO categories (name, slug)
      VALUES (${name}, ${`rubro-${suffix()}`}) RETURNING id`;
    created.categories.push(row.id);
    return row.id;
  }

  /** Una variante «Único», sin color. */
  async function createSingleVariant(productId: string, stock = 1) {
    await sql`
      INSERT INTO product_variants (product_id, color_id, stock_total)
      VALUES (${productId}, NULL, ${stock})`;
  }

  async function readCategorySlug(id: string): Promise<string> {
    const [row] = await sql<{ slug: string }[]>`
      SELECT slug FROM categories WHERE id = ${id}`;
    return row.slug;
  }

  async function createColor(name: string, hex: string): Promise<Color> {
    const slug = `color-${suffix()}`;
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO colors (name, slug, hex_code)
      VALUES (${name}, ${slug}, ${hex}) RETURNING id`;
    created.colors.push(row.id);
    return { id: row.id, name, slug };
  }

  async function createProduct({
    name,
    brand,
    brandId,
    categoryId,
    price,
    colors,
    stock,
    sku = null,
  }: {
    name: string;
    brand: string;
    brandId: string;
    categoryId: string;
    price: string;
    colors: Color[];
    stock: number;
    sku?: string | null;
  }): Promise<TestProduct> {
    const slug = `e2e-${suffix()}`;
    const [product] = await sql<{ id: string }[]>`
      INSERT INTO products (name, slug, brand_id, category_id, price, sku)
      VALUES (${name}, ${slug}, ${brandId}, ${categoryId}, ${price},
              ${sku})
      RETURNING id`;
    created.products.push(product.id);

    const variants: Variant[] = [];
    for (const [order, color] of colors.entries()) {
      const [row] = await sql<{ id: string }[]>`
        INSERT INTO product_variants
          (product_id, color_id, stock_total, sort_order)
        VALUES (${product.id}, ${color.id}, ${stock}, ${order})
        RETURNING id`;
      variants.push({ id: row.id, color });
    }

    return { id: product.id, name, slug, brand, variants };
  }

  /**
   * Con el email ya verificado, para entrar por `/ingresar`. El rol del
   * perfil es lo único que separa a la administradora de una compradora.
   */
  async function createAccount(
    name: string,
    role: "admin" | "customer" = "customer",
  ): Promise<Account> {
    const email = `e2e-${name.toLowerCase()}-${suffix()}@ejemplo.test`;
    const password = `Prueba-${randomUUID()}`;

    const { data, error } = await auth.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (error) throw error;
    created.users.push(data.user.id);

    await sql`
      INSERT INTO user_profiles (id, first_name, last_name, email, phone, role)
      VALUES (${data.user.id}, ${name}, 'De Prueba', ${email},
              '+5492920555555', ${role})`;

    return { id: data.user.id, email, password, name };
  }

  /**
   * Una orden web activa **con el stock reservado**, como la deja el
   * checkout: sin la reserva, finalizarla no tendría qué descontar.
   */
  async function createOrder(
    account: Account,
    rows: {
      variant: Variant;
      product: TestProduct;
      quantity: number;
      price: string;
    }[],
  ): Promise<Order> {
    const [order] = await sql<Order[]>`
      INSERT INTO orders
        (user_id, origin, status, customer_name, customer_email,
         customer_phone, total)
      VALUES
        (${account.id}, 'web', 'activa', ${account.name}, ${account.email},
         '+5492920555555', '0.00')
      RETURNING id, order_number AS "orderNumber"`;

    for (const r of rows) {
      await sql`
        INSERT INTO order_items
          (order_id, variant_id, product_name, brand_name, color_name,
           unit_price, quantity)
        VALUES
          (${order.id}, ${r.variant.id}, ${r.product.name},
           ${r.product.brand}, ${r.variant.color.name}, ${r.price},
           ${r.quantity})`;
      await sql`
        UPDATE product_variants
           SET reserved_stock = reserved_stock + ${r.quantity}
         WHERE id = ${r.variant.id}`;
    }
    await sql`
      UPDATE orders SET total = (
        SELECT sum(subtotal) FROM order_items WHERE order_id = ${order.id})
       WHERE id = ${order.id}`;
    await sql`
      INSERT INTO order_status_history (order_id, from_status, to_status)
      VALUES (${order.id}, NULL, 'activa')`;

    return order;
  }

  /**
   * Sin logo, un medio de pago no entra en la hilera de la portada. Se sube
   * solo la miniatura, la única que la hilera pide.
   */
  async function createPaymentMethodWithLogo(name: string): Promise<void> {
    const base = `e2e/logo-${suffix()}`;
    const file = `${base}-thumb.webp`;
    const logo = await sharp({
      create: { width: 96, height: 48, channels: 3, background: "#2f4a6d" },
    })
      .webp()
      .toBuffer();
    const { error } = await bucket.upload(file, logo, {
      contentType: "image/webp",
    });
    if (error) throw error;

    const [row] = await sql<{ id: string }[]>`
      INSERT INTO payment_methods (name, logo_key)
      VALUES (${name}, ${base}) RETURNING id`;
    created.paymentMethods.push({ id: row.id, file });
  }

  /** Sin logo, al final de la lista. */
  async function createPaymentMethod(name: string): Promise<string> {
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO payment_methods (name, sort_order)
      VALUES (${name},
              (SELECT coalesce(max(sort_order), -1) + 1 FROM payment_methods))
      RETURNING id`;
    created.paymentMethods.push({ id: row.id, file: null });
    return row.id;
  }

  /** Para borrar al final lo que se creó por una pantalla y no por acá. */
  function trackUser(id: string): void {
    created.users.push(id);
  }

  function trackProduct(id: string): void {
    created.products.push(id);
  }

  function trackCatalogRow(
    list: "brands" | "categories" | "colors",
    id: string,
  ): void {
    created[list].push(id);
  }

  /**
   * El storage no tiene carpetas de verdad: se lista cada variante y se borra
   * lo que hay adentro.
   */
  async function deletePhotos(productId: string): Promise<void> {
    const root = `productos/${productId}`;
    const { data: variants, error } = await bucket.list(root);
    if (error) throw error;

    for (const variant of variants) {
      const folder = `${root}/${variant.name}`;
      const { data: files, error: listError } = await bucket.list(folder);
      if (listError) throw listError;
      if (files.length === 0) continue;

      const { error: deleteError } = await bucket.remove(
        files.map((a) => `${folder}/${a.name}`),
      );
      if (deleteError) throw deleteError;
    }
  }

  /** Borrar la cuenta se lleva la fila, no el archivo de Storage. */
  async function deleteAvatar(userId: string): Promise<void> {
    const folder = `usuarios/${userId}`;
    const { data: files, error } = await bucket.list(folder);
    if (error) throw error;
    if (files.length === 0) return;

    const { error: deleteError } = await bucket.remove(
      files.map((a) => `${folder}/${a.name}`),
    );
    if (deleteError) throw deleteError;
  }

  /**
   * Un pedido confirmado avisa por Resend con la clave real de `.env.local`:
   * `delivered@resend.dev` acepta el envío y no se lo entrega a nadie. Gasta
   * uno del cupo por corrida.
   */
  async function useTestNotificationEmail(): Promise<void> {
    const [row] = await sql<{ email: string }[]>`
      SELECT admin_notification_email AS email FROM site_settings WHERE id = 1`;
    if (!row)
      throw new Error("La base local no tiene fila en `site_settings`.");
    originalNotificationEmail = row.email;
    await sql`
      UPDATE site_settings SET admin_notification_email = 'delivered@resend.dev'
       WHERE id = 1`;
  }

  /** Solo los dígitos. */
  async function readWhatsappNumber(): Promise<string> {
    const [row] = await sql<{ whatsappNumber: string }[]>`
      SELECT whatsapp_number AS "whatsappNumber" FROM site_settings WHERE id = 1`;
    return row.whatsappNumber.replace(/\D/g, "");
  }

  async function deleteFile(key: string): Promise<void> {
    const { error } = await bucket.remove([key]);
    if (error) throw error;
  }

  /**
   * Las órdenes antes que las cuentas, por el CHECK `web_order_has_user`, y
   * antes que los productos, porque sus renglones apuntan a las variantes.
   * Borrar la cuenta en GoTrue se lleva en cascada el resto.
   */
  async function teardown(): Promise<void> {
    if (originalNotificationEmail !== null) {
      await sql`
        UPDATE site_settings SET admin_notification_email = ${originalNotificationEmail}
         WHERE id = 1`;
      originalNotificationEmail = null;
    }
    for (const id of created.users.splice(0)) {
      await sql`DELETE FROM orders WHERE user_id = ${id}`;
      const { error } = await auth.deleteUser(id);
      if (error) throw error;
      await deleteAvatar(id);
    }
    for (const id of created.products.splice(0)) {
      await sql`
        DELETE FROM orders WHERE id IN (
          SELECT i.order_id FROM order_items i
            JOIN product_variants v ON v.id = i.variant_id
           WHERE v.product_id = ${id})`;
      await sql`DELETE FROM products WHERE id = ${id}`;
      await deletePhotos(id);
    }
    for (const id of created.brands.splice(0)) {
      await sql`DELETE FROM brands WHERE id = ${id}`;
    }
    for (const id of created.categories.splice(0)) {
      await sql`DELETE FROM categories WHERE id = ${id}`;
    }
    for (const id of created.colors.splice(0)) {
      await sql`DELETE FROM colors WHERE id = ${id}`;
    }
    for (const { id, file } of created.paymentMethods.splice(0)) {
      // Se lleva sus promociones de cuotas en cascada.
      await sql`DELETE FROM payment_methods WHERE id = ${id}`;
      if (file === null) continue;
      const { error } = await bucket.remove([file]);
      if (error) throw error;
    }
    await sql.end();
  }

  return {
    sql,
    createBrand,
    createCategory,
    readCategorySlug,
    createSingleVariant,
    createColor,
    createProduct,
    createAccount,
    createOrder,
    createPaymentMethodWithLogo,
    createPaymentMethod,
    trackUser,
    trackProduct,
    trackCatalogRow,
    useTestNotificationEmail,
    readWhatsappNumber,
    deleteFile,
    teardown,
  };
}
