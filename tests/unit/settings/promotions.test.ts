import { inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { db } from "@/db";
import { paymentMethods } from "@/db/schema";
import { installment } from "@/lib/money";
import {
  promotionSource,
  promotionsForPrice,
  type ActivePromotion,
} from "@/modules/settings/promotions";
import {
  listPaymentMethods,
  readActivePromotions,
} from "@/modules/settings/queries";
import { createPromotionInput } from "@/modules/settings/schemas";

/**
 * RF-40. Lo que no se ve leyendo el código:
 *
 *   · Que la cuota se redondee HACIA ARRIBA, y que sea la única cuenta del
 *     sistema que lo hace: tres cuotas tienen que sumar al menos el precio.
 *   · Que la vigencia se mida con el día de Argentina, no con el de UTC.
 *   · Que la destacada sea la de más cuotas sin recargo, y si no hay, la de
 *     cuota más baja, con los empates para el orden de los medios.
 */

describe("la cuota (RF-40)", () => {
  test("sin recargo, se redondea al centavo hacia arriba", () => {
    // 37000 / 3 = 12333,333… → 12333,34, y tres de esas no quedan cortas.
    expect(installment("37000.00", "0.00", 3)).toBe("12333.34");
  });

  test("con recargo, sobre el precio con el recargo", () => {
    // 37000 × 1,15 / 3 = 14183,333… → 14183,34
    expect(installment("37000.00", "15.00", 3)).toBe("14183.34");
  });

  test("una división exacta no suma un centavo", () => {
    expect(installment("36000.00", "0.00", 3)).toBe("12000.00");
  });

  test("recargo con decimales", () => {
    // 10000 × 1,125 / 6 = 1875
    expect(installment("10000.00", "12.50", 6)).toBe("1875.00");
  });

  test("menos de 2 cuotas no es una promoción de cuotas", () => {
    expect(() => installment("1000.00", "0.00", 1)).toThrow(RangeError);
  });
});

describe("cuál se muestra (RF-40)", () => {
  const p = (
    id: string,
    method: string,
    installments: number,
    surcharge = "0.00",
    minAmount: string | null = null,
  ): ActivePromotion => ({
    id,
    methodName: method,
    plan: null,
    logoUrl: null,
    installments,
    surcharge,
    minAmount,
  });

  test("sin ninguna, no hay nada que mostrar", () => {
    expect(promotionsForPrice([], "1000.00")).toEqual({
      featured: null,
      all: [],
    });
  });

  test("gana la de más cuotas sin recargo, aunque haya otra con cuota más baja", () => {
    const r = promotionsForPrice(
      [
        p("a", "Go Cuotas", 3),
        p("b", "Naranja X", 12, "40.00"),
        p("c", "Visa", 6),
      ],
      "12000.00",
    );
    expect(r.featured?.id).toBe("c");
  });

  test("todas, para el modal: la destacada incluida, primero las sin recargo y de menos a más cuotas", () => {
    const r = promotionsForPrice(
      [
        p("doce", "Visa", 12, "40.00"),
        p("seis", "Go Cuotas", 6),
        p("tresRecargo", "Naranja X", 3, "15.00"),
        p("tres", "Go Cuotas", 3),
        p("tresOtro", "Naranja X", 3),
      ],
      "12000.00",
    );
    expect(r.all.map((x) => x.id)).toEqual([
      // Empatadas en 3: en el orden en que llegaron, que es el de los medios.
      "tres",
      "tresOtro",
      "seis",
      "tresRecargo",
      "doce",
    ]);
  });

  test("si ninguna es sin recargo, gana la de cuota más baja", () => {
    const r = promotionsForPrice(
      [p("a", "Naranja X", 3, "10.00"), p("b", "Visa", 12, "50.00")],
      "12000.00",
    );
    // 12000 × 1,1 / 3 = 4400; 12000 × 1,5 / 12 = 1500
    expect(r.featured?.id).toBe("b");
  });

  test("en un empate gana la del medio que va primero", () => {
    const r = promotionsForPrice(
      [p("a", "Go Cuotas", 3), p("b", "Naranja X", 3)],
      "9000.00",
    );
    expect(r.featured?.id).toBe("a");
  });

  test("la que pide un mínimo que el precio no alcanza no aparece", () => {
    const r = promotionsForPrice(
      [p("a", "Go Cuotas", 6, "0.00", "20000.00"), p("b", "Visa", 3)],
      "19999.99",
    );
    expect(r.featured?.id).toBe("b");
    expect(r.all.map((x) => x.id)).toEqual(["b"]);
  });

  test("el precio justo en el mínimo alcanza", () => {
    const r = promotionsForPrice(
      [p("a", "Go Cuotas", 6, "0.00", "20000.00")],
      "20000.00",
    );
    expect(r.featured?.id).toBe("a");
  });
});

describe("con quién (RF-40)", () => {
  test("sin plan, el medio; con plan, «Plan Z de NaranjaX»", () => {
    expect(promotionSource({ methodName: "NaranjaX", plan: null })).toBe(
      "NaranjaX",
    );
    expect(promotionSource({ methodName: "NaranjaX", plan: "Plan Z" })).toBe(
      "Plan Z de NaranjaX",
    );
  });
});

describe("validación (RF-40)", () => {
  const base = {
    paymentMethodId: "00000000-0000-4000-8000-000000000000",
    plan: "",
    installments: 3,
    surcharge: "",
    startsOn: "2026-11-01",
    endsOn: "2026-11-30",
    minAmount: "",
  };

  test("el plan se recorta, y vacío es NULL", () => {
    expect(
      createPromotionInput.safeParse({ ...base, plan: "  Plan Z " }).data?.plan,
    ).toBe("Plan Z");
    expect(
      createPromotionInput.safeParse({ ...base, plan: "" }).data?.plan,
    ).toBeNull();
    expect(
      createPromotionInput.safeParse({ ...base, plan: "x".repeat(41) }).success,
    ).toBe(false);
  });

  test("recargo vacío es sin interés, y mínimo vacío es NULL", () => {
    const r = createPromotionInput.safeParse(base);
    expect(r.data?.surcharge).toBe("0.00");
    expect(r.data?.minAmount).toBeNull();
  });

  test("el recargo acepta coma decimal y el signo de porcentaje", () => {
    expect(
      createPromotionInput.safeParse({ ...base, surcharge: "15,5 %" }).data
        ?.surcharge,
    ).toBe("15.50");
  });

  test("un recargo negativo lo dice así, no como «no es un número»", () => {
    const r = createPromotionInput.safeParse({ ...base, surcharge: "-5" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toBe(
      "El recargo no puede ser negativo: vacío o 0 es sin interés.",
    );
  });

  test("el mínimo acepta punto de miles", () => {
    expect(
      createPromotionInput.safeParse({ ...base, minAmount: "20.000" }).data
        ?.minAmount,
    ).toBe("20000.00");
  });

  test("sin fecha de fin, no vence", () => {
    expect(
      createPromotionInput.safeParse({ ...base, endsOn: "" }).data?.endsOn,
    ).toBeNull();
  });

  test("el fin antes del inicio se rechaza en «hasta»", () => {
    const r = createPromotionInput.safeParse({ ...base, endsOn: "2026-10-31" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["endsOn"]);
  });

  test("1 cuota, o más de 48, no", () => {
    expect(
      createPromotionInput.safeParse({ ...base, installments: 1 }).success,
    ).toBe(false);
    expect(
      createPromotionInput.safeParse({ ...base, installments: 49 }).success,
    ).toBe(false);
  });

  test("un recargo de más de 200 % no", () => {
    expect(
      createPromotionInput.safeParse({ ...base, surcharge: "201" }).success,
    ).toBe(false);
  });
});

describe("contra Postgres (RF-40)", () => {
  const brand = `t-promo-${Date.now()}`;
  const methods: string[] = [];
  let activeMethod: string;
  let inactiveMethod: string;
  let today: string;

  async function createMethod(name: string, isActive = true) {
    const [row] = await db.execute<{ id: string }>(sql`
      INSERT INTO payment_methods (name, is_active, sort_order)
      VALUES (${name}, ${isActive},
              (SELECT coalesce(max(sort_order), -1) + 1 FROM payment_methods))
      RETURNING id`);
    methods.push(row.id);
    return row.id;
  }

  async function promo(
    method: string,
    installments: number,
    from: string,
    to: string | null,
    isActive = true,
  ) {
    const [row] = await db.execute<{ id: string }>(sql`
      INSERT INTO payment_promotions
             (payment_method_id, installments, starts_on, ends_on, is_active)
      VALUES (${method}, ${installments}, ${from}, ${to}, ${isActive})
      RETURNING id`);
    return row.id;
  }

  /** Un día relativo a hoy en Argentina, como `AAAA-MM-DD`. */
  async function day(delta: number) {
    const [f] = await db.execute<{ d: string }>(sql`
      SELECT ((now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date
              + ${delta}::int)::text AS d`);
    return f.d;
  }

  const ids: Record<string, string> = {};

  beforeAll(async () => {
    today = await day(0);
    activeMethod = await createMethod(`Go Cuotas ${brand}`);
    inactiveMethod = await createMethod(`Apagado ${brand}`, false);

    ids.vigente = await promo(activeMethod, 3, await day(-5), await day(5));
    ids.terminaHoy = await promo(activeMethod, 4, await day(-5), today);
    ids.empiezaHoy = await promo(activeMethod, 5, today, null);
    ids.vencida = await promo(activeMethod, 6, await day(-10), await day(-1));
    ids.programada = await promo(activeMethod, 7, await day(1), await day(10));
    ids.apagada = await promo(
      activeMethod,
      8,
      await day(-1),
      await day(1),
      false,
    );
    ids.deMedioApagado = await promo(inactiveMethod, 9, await day(-1), null);
  });

  afterAll(async () => {
    if (methods.length) {
      await db
        .delete(paymentMethods)
        .where(inArray(paymentMethods.id, methods));
    }
  });

  test("la tienda ve solo las vigentes hoy, activas y de un medio activo", async () => {
    const seen = new Set((await readActivePromotions()).map((p) => p.id));
    expect(seen.has(ids.vigente)).toBe(true);
    // Los bordes son inclusivos: el último día todavía vale, y el primero ya.
    expect(seen.has(ids.terminaHoy)).toBe(true);
    expect(seen.has(ids.empiezaHoy)).toBe(true);
    expect(seen.has(ids.vencida)).toBe(false);
    expect(seen.has(ids.programada)).toBe(false);
    expect(seen.has(ids.apagada)).toBe(false);
    expect(seen.has(ids.deMedioApagado)).toBe(false);
  });

  test("el recargo y el mínimo llegan como texto, listos para `lib/money`", async () => {
    const p = (await readActivePromotions()).find((x) => x.id === ids.vigente);
    expect(p).toMatchObject({
      installments: 3,
      surcharge: "0.00",
      minAmount: null,
      plan: null,
      logoUrl: null,
    });
    expect(p?.methodName).toBe(`Go Cuotas ${brand}`);
  });

  test("el panel trae todas, con su estado, y las vencidas al final", async () => {
    let found;
    for (let page = 1; !found; page++) {
      const { items } = await listPaymentMethods(page);
      if (!items.length) break;
      found = items.find((m) => m.id === activeMethod);
    }
    const statuses = Object.fromEntries(
      found!.promotions.map((p) => [p.id, p.status]),
    );
    expect(statuses[ids.vigente]).toBe("vigente");
    expect(statuses[ids.terminaHoy]).toBe("vigente");
    expect(statuses[ids.vencida]).toBe("vencida");
    expect(statuses[ids.programada]).toBe("programada");
    // Apagada sigue siendo vigente por fecha: `isActive` es aparte.
    expect(statuses[ids.apagada]).toBe("vigente");
    expect(found!.promotions.at(-1)?.id).toBe(ids.vencida);
  });

  test("la base rechaza un fin anterior al inicio y 1 cuota", async () => {
    await expect(
      promo(activeMethod, 3, today, await day(-1)),
    ).rejects.toThrow();
    await expect(promo(activeMethod, 1, today, null)).rejects.toThrow();
  });

  test("borrar el medio de pago se lleva sus promociones", async () => {
    await db
      .delete(paymentMethods)
      .where(inArray(paymentMethods.id, [inactiveMethod]));
    const [{ n }] = await db.execute<{ n: number }>(sql`
      SELECT count(*)::int AS n FROM payment_promotions
       WHERE id = ${ids.deMedioApagado}`);
    expect(n).toBe(0);
  });
});
