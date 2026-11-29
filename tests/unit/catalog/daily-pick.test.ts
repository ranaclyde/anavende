import { describe, expect, test } from "vitest";

import { argentinaDayNumber } from "@/lib/scenes";
import { dailyPick } from "@/lib/daily-pick";

/**
 * Las seis categorías del hero (TS §10.5): las mismas todo el día, otras al
 * siguiente, y con el día de Argentina.
 */

const categories = Array.from({ length: 31 }, (_, i) => ({
  id: `c${String(i).padStart(2, "0")}`,
}));
const ids = (l: { id: string }[]) => l.map((c) => c.id);

describe("dailyPick", () => {
  test("mismo día, mismas categorías, aunque lleguen en otro orden", () => {
    const today = dailyPick(categories, 6, 20261120);
    const again = dailyPick([...categories].reverse(), 6, 20261120);
    expect(ids(again)).toEqual(ids(today));
  });

  test("seis distintas, y otro grupo al día siguiente", () => {
    const today = dailyPick(categories, 6, 20261120);
    const tomorrow = dailyPick(categories, 6, 20261121);
    expect(new Set(ids(today)).size).toBe(6);
    expect(ids(tomorrow)).not.toEqual(ids(today));
  });

  test("en unos días pasan casi todas", () => {
    const seen = new Set<string>();
    for (let d = 1; d <= 10; d++)
      for (const c of dailyPick(categories, 6, 20261100 + d)) seen.add(c.id);
    expect(seen.size).toBeGreaterThanOrEqual(25);
  });

  test("con menos de seis van las que haya, y no toca la lista original", () => {
    const few = categories.slice(0, 3);
    const copy = [...few];
    expect(dailyPick(few, 6, 20261120)).toHaveLength(3);
    expect(few).toEqual(copy);
    expect(dailyPick([], 6, 20261120)).toEqual([]);
  });
});

describe("argentinaDayNumber", () => {
  test("cambia a la medianoche de Argentina, no a la de UTC", () => {
    // 02:59 UTC del 21 = 23:59 del 20 en Argentina.
    expect(argentinaDayNumber(new Date("2026-11-21T02:59:00Z"))).toBe(20261120);
    expect(argentinaDayNumber(new Date("2026-11-21T03:00:00Z"))).toBe(20261121);
  });
});
