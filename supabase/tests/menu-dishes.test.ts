// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { LANGUAGES } from "../../src/lib/menu/languages";
import { createDatabase } from "./database";

/** The restaurant's printed menu, loaded by a migration (FR-Q14). */

let database: Awaited<ReturnType<typeof createDatabase>>;

type Row = {
  category: Record<string, string>;
  name: Record<string, string>;
  description: Record<string, string>;
  price: number;
  tags: string[];
};

let rows: Row[];

beforeAll(async () => {
  database = await createDatabase();
  // What a guest reads, without an account.
  rows = await database.as<Row>(
    null,
    `select c.name as category, i.name, i.description, i.price, i.tags
        from public.menu_items i
        join public.menu_categories c on c.id = i.category_id
      order by c.sort_order, i.sort_order`,
  );
}, 60_000);
afterAll(() => database.db.close());

describe("the restaurant's menu", () => {
  it("has every category and dish of the printed menu", () => {
    expect(new Set(rows.map((row) => row.category.vi)).size).toBe(14);
    expect(rows).toHaveLength(81);
    expect(rows[0].name.vi).toBe("Thịt luộc cuốn rau rừng (phần vừa)");
    expect(rows.at(-1)).toMatchObject({
      name: { vi: "Bia Heineken (thùng 24 lon)" },
      price: 600_000,
    });
  });

  it("names every dish and category in every language of the menu", () => {
    for (const row of rows) {
      for (const { code } of LANGUAGES) {
        expect(row.name[code]?.trim(), `${row.name.vi} ${code}`).toBeTruthy();
        expect(
          row.category[code]?.trim(),
          `${row.category.vi} ${code}`,
        ).toBeTruthy();
      }
    }
  });

  it("keeps the printed prices", () => {
    const price = (vi: string) => rows.find((row) => row.name.vi === vi)?.price;
    expect(price("Ba rọi kho")).toBe(150_000);
    expect(price("Lẩu mắm")).toBe(449_000);
    expect(price("Cà phê đen")).toBe(20_000);
    expect(price("Bia Tiger nâu (lon)")).toBe(21_000);
    expect(rows.every((row) => row.price > 0)).toBe(true);
  });

  it("marks vegetarian dishes and says what is seasonal", () => {
    const vegetarian = rows.filter((row) => row.tags.includes("vegetarian"));
    expect(vegetarian).toHaveLength(7);
    expect(
      rows.find((row) => row.name.vi === "Bông bí xào tỏi")?.description.en,
    ).toBe("Seasonal");
  });
});
