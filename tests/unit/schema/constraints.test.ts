import { sql } from "drizzle-orm";
import { describe, expect, test } from "vitest";

import {
  inRolledBackTransaction,
  rejects,
  type Tx,
} from "@/tests/support/transaction";

/**
 * Que un CHECK exista no prueba que rechace, y `db:verify` solo comprueba
 * que esté declarado. Los casos aceptados leen la fila de vuelta: una
 * sentencia que no falla y tampoco escribe se ve igual desde afuera.
 */

/**
 * Un sufijo por corrida: aunque la transacción se revierta, mientras vive los
 * nombres y slugs chocan con lo que ya haya en la base (un 23505 ajeno a lo
 * que se prueba).
 */
const n = () => Date.now() + Math.floor(Math.random() * 1000);

async function scaffold(tx: Tx) {
  const s = n();
  const [brand] = await tx.execute<{ id: string }>(sql`
    INSERT INTO brands (name, slug)
    VALUES (${`Logitech ${s}`}, ${`logitech-${s}`}) RETURNING id`);
  const [category] = await tx.execute<{ id: string }>(sql`
    INSERT INTO categories (name, slug)
    VALUES (${`Teclados ${s}`}, ${`teclados-${s}`}) RETURNING id`);
  return { brand: brand.id, category: category.id, s };
}

async function createProduct(tx: Tx) {
  const { brand, category, s } = await scaffold(tx);
  const [p] = await tx.execute<{
    id: string;
    price: string;
    discount: string;
    final_price: string;
  }>(sql`
    INSERT INTO products (name, slug, brand_id, category_id, price, discount)
    VALUES ('Teclado Mecánico K120', ${`k120-${s}`}, ${brand}, ${category},
            27500.00, 3000.00)
    RETURNING id, price, discount, final_price`);
  return { ...p, brand, category, s };
}

describe("products — RN-04b, §7.2", () => {
  test("rechaza descuento igual al precio", async () => {
    await inRolledBackTransaction(async (tx) => {
      const { brand, category, s } = await scaffold(tx);
      await rejects(
        tx,
        (sp) =>
          sp.execute(sql`
            INSERT INTO products (name,slug,brand_id,category_id,price,discount)
            VALUES ('A',${`a-${s}`},${brand},${category},1000.00,1000.00)`),
        /discount_valid/i,
      );
    });
  });

  test("rechaza descuento mayor al precio", async () => {
    await inRolledBackTransaction(async (tx) => {
      const { brand, category, s } = await scaffold(tx);
      await rejects(
        tx,
        (sp) =>
          sp.execute(sql`
            INSERT INTO products (name,slug,brand_id,category_id,price,discount)
            VALUES ('B',${`b-${s}`},${brand},${category},1000.00,1500.00)`),
        /discount_valid/i,
      );
    });
  });

  test("rechaza precio cero", async () => {
    await inRolledBackTransaction(async (tx) => {
      const { brand, category, s } = await scaffold(tx);
      await rejects(
        tx,
        (sp) =>
          sp.execute(sql`
            INSERT INTO products (name,slug,brand_id,category_id,price)
            VALUES ('C',${`c-${s}`},${brand},${category},0)`),
        /price/i,
      );
    });
  });

  test("`final_price` lo calcula la base: 27500 − 3000 = 24500", async () => {
    await inRolledBackTransaction(async (tx) => {
      const p = await createProduct(tx);
      // Como texto: es `numeric`, y compararlo como flotante es lo que
      // `lib/money.ts` existe para impedir.
      expect(p.final_price).toBe("24500.00");
    });
  });
});

describe("product_variants — §8.2", () => {
  async function createVariant(tx: Tx) {
    const p = await createProduct(tx);
    const [v] = await tx.execute<{ id: string }>(sql`
      INSERT INTO product_variants (product_id, stock_total, reserved_stock)
      VALUES (${p.id}, 5, 2) RETURNING id`);
    return { variant: v.id, product: p.id };
  }

  async function counters(tx: Tx, id: string) {
    const [f] = await tx.execute<{ total: number; reserved: number }>(sql`
      SELECT stock_total AS total, reserved_stock AS reserved
        FROM product_variants WHERE id = ${id}`);
    return f;
  }

  test("rechaza una reserva mayor al total", async () => {
    await inRolledBackTransaction(async (tx) => {
      const { variant } = await createVariant(tx);
      await rejects(
        tx,
        (sp) =>
          sp.execute(sql`
            UPDATE product_variants SET reserved_stock = 9 WHERE id = ${variant}`),
        /reserved_within_total/i,
      );
    });
  });

  test("rechaza una reserva negativa", async () => {
    await inRolledBackTransaction(async (tx) => {
      const { variant } = await createVariant(tx);
      await rejects(
        tx,
        (sp) =>
          sp.execute(sql`
            UPDATE product_variants SET reserved_stock = -1 WHERE id = ${variant}`),
        /reserved_not_negative/i,
      );
    });
  });

  /**
   * RF-24 y §8.1: una orden manual creada ya finalizada puede dejar
   * `stock_total` negativo; es la señal de discrepancia y no se esconde.
   */
  test("acepta stock_total negativo sin reservas (§5.4: señal de discrepancia)", async () => {
    await inRolledBackTransaction(async (tx) => {
      const { variant } = await createVariant(tx);
      await tx.execute(sql`
        UPDATE product_variants SET reserved_stock = 0, stock_total = -2
         WHERE id = ${variant}`);
      expect(await counters(tx, variant)).toEqual({
        total: -2,
        reserved: 0,
      });
    });
  });

  /**
   * El caso que justifica la guarda `stock_total < 0`: con reserva viva,
   * `2 <= -2` es falso, y sin la guarda el CHECK implicaría en silencio
   * `stock_total >= 0` y rompería RF-24 (§5.4).
   */
  test("acepta stock_total negativo CON reservas web vivas (§8.1)", async () => {
    await inRolledBackTransaction(async (tx) => {
      const { variant } = await createVariant(tx);
      await tx.execute(sql`
        UPDATE product_variants SET stock_total = -2 WHERE id = ${variant}`);
      expect(await counters(tx, variant)).toEqual({
        total: -2,
        reserved: 2,
      });
    });
  });

  test("una variante no puede tomar sus propias imágenes", async () => {
    await inRolledBackTransaction(async (tx) => {
      const { variant } = await createVariant(tx);
      await rejects(
        tx,
        (sp) =>
          sp.execute(sql`
            UPDATE product_variants SET images_source_id = ${variant}
             WHERE id = ${variant}`),
        /images_source_not_self/i,
      );
    });
  });

  test("no puede haber dos variantes del mismo producto sin color", async () => {
    await inRolledBackTransaction(async (tx) => {
      const { product } = await createVariant(tx);
      await rejects(
        tx,
        (sp) =>
          sp.execute(sql`
            INSERT INTO product_variants (product_id) VALUES (${product})`),
        /variant_product_color_key|duplicate key/i,
      );
    });
  });
});

describe("user_profiles — RF-27", () => {
  /**
   * `auth.users` con SQL crudo: el esquema de GoTrue no se administra con
   * Drizzle, pero la clave foránea que se prueba apunta ahí.
   */
  async function createAdmin(tx: Tx) {
    const email = `ana-${n()}@test.local`;
    const [u] = await tx.execute<{ id: string }>(sql`
      INSERT INTO auth.users (id, instance_id, aud, role, email)
      VALUES (gen_random_uuid(), '00000000-0000-0000-0000-000000000000',
              'authenticated', 'authenticated', ${email})
      RETURNING id`);
    await tx.execute(sql`
      INSERT INTO user_profiles (id, first_name, last_name, email, phone, role)
      VALUES (${u.id}, 'Ana', 'Vende', ${email}, '+5491100000000', 'admin')`);
    return u.id;
  }

  test("bloquear SIN motivo se rechaza", async () => {
    await inRolledBackTransaction(async (tx) => {
      const id = await createAdmin(tx);
      await rejects(
        tx,
        (sp) =>
          sp.execute(sql`
            UPDATE user_profiles SET is_banned = true WHERE id = ${id}`),
        /ban_has_reason/i,
      );
    });
  });

  test("bloquear CON motivo se acepta", async () => {
    await inRolledBackTransaction(async (tx) => {
      const id = await createAdmin(tx);
      await tx.execute(sql`
        UPDATE user_profiles SET is_banned = true, ban_reason = 'Prueba'
         WHERE id = ${id}`);

      const [f] = await tx.execute<{ banned: boolean; reason: string }>(sql`
        SELECT is_banned AS banned, ban_reason AS reason
          FROM user_profiles WHERE id = ${id}`);
      expect(f).toEqual({ banned: true, reason: "Prueba" });
    });
  });

  test("un evento de historial que no existe se rechaza", async () => {
    // La tabla guarda dos eventos y nada más: uno de más tiene que romper acá
    // y no aparecer como una fila muda en la ficha de alguien.
    await inRolledBackTransaction(async (tx) => {
      const id = await createAdmin(tx);
      await rejects(
        tx,
        (sp) =>
          sp.execute(sql`
            INSERT INTO user_status_history (user_id, event)
            VALUES (${id}, 'suspension')`),
        /user_event_valid/i,
      );
    });
  });

  test("un rol que no existe se rechaza", async () => {
    await inRolledBackTransaction(async (tx) => {
      const id = await createAdmin(tx);
      await rejects(
        tx,
        (sp) =>
          sp.execute(sql`
            UPDATE user_profiles SET role = 'superadmin' WHERE id = ${id}`),
        /role_valid/i,
      );
    });
  });

  /**
   * De este `ON DELETE CASCADE` depende la compensación de §13.4 paso 3: si el
   * perfil sobreviviera a la identidad, quedaría huérfano.
   */
  test("borrar la identidad se lleva el perfil (ON DELETE CASCADE)", async () => {
    await inRolledBackTransaction(async (tx) => {
      const id = await createAdmin(tx);
      await tx.execute(sql`DELETE FROM auth.users WHERE id = ${id}`);

      const remaining = await tx.execute(
        sql`SELECT 1 FROM user_profiles WHERE id = ${id}`,
      );
      expect(remaining).toHaveLength(0);
    });
  });
});

describe("orders — §5.6", () => {
  test("una orden web SIN usuario se rechaza", async () => {
    await inRolledBackTransaction(async (tx) => {
      await rejects(
        tx,
        (sp) =>
          sp.execute(sql`
            INSERT INTO orders (origin, customer_name, customer_phone)
            VALUES ('web','Alguien','+5491100000000')`),
        /web_order_has_user/i,
      );
    });
  });

  test("una orden manual SIN usuario se acepta (RF-24)", async () => {
    await inRolledBackTransaction(async (tx) => {
      const [o] = await tx.execute<{ id: string; origin: string }>(sql`
        INSERT INTO orders (origin, customer_name, customer_phone)
        VALUES ('manual','Cliente de mostrador','+5491100000000')
        RETURNING id, origin`);
      expect(o.origin).toBe("manual");
    });
  });
});

describe("site_settings — §5.9", () => {
  test("no puede haber una segunda fila de configuración", async () => {
    await inRolledBackTransaction(async (tx) => {
      // La base puede tener ya su fila: se saca dentro de la transacción, o el
      // test depende de la máquina de cada quien.
      await tx.execute(sql`DELETE FROM site_settings`);
      await tx.execute(sql`
        INSERT INTO site_settings (id, whatsapp_number, admin_notification_email)
        VALUES (1,'+5491100000000','ana@test.local')`);

      await rejects(
        tx,
        (sp) =>
          sp.execute(sql`
            INSERT INTO site_settings (id, whatsapp_number, admin_notification_email)
            VALUES (2,'+5491100000001','otra@test.local')`),
        /singleton/i,
      );
    });
  });
});
