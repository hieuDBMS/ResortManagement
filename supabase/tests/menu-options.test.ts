// @vitest-environment node
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createDatabase } from "./database";

/** Each dish's own choices, priced by the database (FR-Q16, ADR 0022). */

let database: Awaited<ReturnType<typeof createDatabase>>;
let manager: string;
let token: string;
let pho: string;
let plain: string;

const OPTIONS = [
  {
    id: "size",
    name: { vi: "Cỡ", en: "Size" },
    min: 1,
    max: 1,
    choices: [
      { id: "regular", name: { vi: "Vừa", en: "Regular" }, price: 0 },
      { id: "large", name: { vi: "Lớn", en: "Large", ko: "대" }, price: 15000 },
    ],
  },
  {
    id: "extras",
    name: { vi: "Thêm", en: "Extras" },
    min: 0,
    max: 2,
    choices: [
      { id: "egg", name: { vi: "Trứng", en: "Egg" }, price: 5000 },
      { id: "beef", name: { vi: "Thêm bò", en: "More beef" }, price: 30000 },
      { id: "herbs", name: { vi: "Thêm rau", en: "Herbs" }, price: 0 },
    ],
  },
];

type Placed = { id: string; number: number; total: number; status: string };

const order = (lines: unknown) =>
  database.as<Placed>(
    null,
    "select * from public.place_menu_order($1, $2, $3::jsonb, null, 'ko')",
    [token, randomUUID(), JSON.stringify(lines)],
  );

const hintOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
    return "no error";
  } catch (error) {
    return (error as { hint?: string }).hint ?? String(error);
  }
};

const setOptions = (id: string, options: unknown) =>
  database.as(
    manager,
    "update public.menu_items set options = $2 where id = $1",
    [id, JSON.stringify(options)],
  );

beforeAll(async () => {
  database = await createDatabase();
  manager = await database.createUser("quan-ly", "manager");
  await database.db.exec(
    "delete from public.menu_items; delete from public.menu_categories;",
  );
  const [category] = await database.as<{ id: string }>(
    manager,
    `insert into public.menu_categories (name) values ('{"vi":"Món chính"}') returning id`,
  );
  const items = await database.as<{ id: string }>(
    manager,
    `insert into public.menu_items (category_id, name, price, options) values
        ($1, '{"vi":"Phở bò","en":"Beef pho"}', 65000, $2::jsonb),
        ($1, '{"vi":"Cơm trắng"}', 10000, '[]')
      returning id`,
    [category.id, JSON.stringify(OPTIONS)],
  );
  [pho, plain] = items.map((item) => item.id);
  const [place] = await database.as<{ token: string }>(
    manager,
    "insert into public.menu_places (kind, label) values ('table', '7') returning token",
  );
  token = place.token;
}, 60_000);
afterAll(() => database.db.close());

describe("a dish's options", () => {
  it("are read by guests with the menu", async () => {
    const [row] = await database.as<{ options: unknown }>(
      null,
      "select options from public.menu_items where id = $1",
      [pho],
    );
    expect(row.options).toEqual(OPTIONS);
  });

  it("must be well formed", async () => {
    const group = OPTIONS[0];
    const bad = [
      {},
      [{ ...group, id: "Cỡ" }],
      [group, group],
      [{ ...group, name: { en: "Size" } }],
      [{ ...group, min: 2, max: 1 }],
      [{ ...group, max: 3 }],
      [{ ...group, max: 0 }],
      [{ ...group, min: 0.5 }],
      [{ ...group, choices: [] }],
      [{ ...group, choices: [group.choices[0], group.choices[0]] }],
      [{ ...group, choices: [{ ...group.choices[1], price: -1000 }] }],
      [{ ...group, choices: [{ ...group.choices[1], price: 20_000_000 }] }],
      [{ ...group, choices: [{ ...group.choices[1], price: "15000" }] }],
    ];
    for (const options of bad) {
      await expect(setOptions(plain, options)).rejects.toThrow();
    }
    await setOptions(plain, []);
  });
});

describe("an order with choices", () => {
  it("prices each line with what its choices add", async () => {
    const [placed] = await order([
      {
        item_id: pho,
        quantity: 2,
        choices: ["size/large", "extras/egg", "extras/herbs"],
      },
      { item_id: pho, quantity: 1, choices: ["size/regular"] },
      { item_id: plain, quantity: 3 },
    ]);
    // 2 × (65 000 + 15 000 + 5 000) + 65 000 + 3 × 10 000
    expect(placed.total).toBe(265_000);
    const [saved] = await database.as<{ lines: Record<string, unknown>[] }>(
      manager,
      "select lines from public.menu_orders where id = $1",
      [placed.id],
    );
    expect(saved.lines[0]).toMatchObject({
      name_vi: "Phở bò",
      quantity: 2,
      price: 85_000,
      // In the order of the dish's groups and choices, whatever the phone sent.
      choices: [
        {
          key: "size/large",
          group_vi: "Cỡ",
          name_vi: "Lớn",
          name: "대",
          price: 15_000,
        },
        { group_vi: "Thêm", name_vi: "Trứng", name: "Egg", price: 5_000 },
        { group_vi: "Thêm", name_vi: "Thêm rau", name: "Herbs", price: 0 },
      ],
    });
    expect(saved.lines[2]).toMatchObject({ price: 10_000, choices: [] });
  });

  it("needs a choice in a required group, and no more than allowed", async () => {
    for (const choices of [
      [],
      ["size/regular", "size/large"],
      ["size/regular", "extras/egg", "extras/beef", "extras/herbs"],
      ["size/huge"],
      ["sauce/regular"],
    ]) {
      expect(
        await hintOf(order([{ item_id: pho, quantity: 1, choices }])),
      ).toBe("options_changed");
    }
    for (const choices of [["size/large", "size/large"], [1], "size/large"]) {
      expect(
        await hintOf(order([{ item_id: pho, quantity: 1, choices }])),
      ).toBe("lines_invalid");
    }
  });

  it("takes no price from the phone", async () => {
    const [placed] = await order([
      {
        item_id: pho,
        quantity: 1,
        price: 1,
        choices: ["size/large"],
        extra: 1,
      },
    ]);
    expect(placed.total).toBe(80_000);
  });

  it("says the options changed when a manager changed them", async () => {
    await setOptions(pho, [
      { ...OPTIONS[0], choices: [OPTIONS[0].choices[0]] },
    ]);
    expect(
      await hintOf(
        order([{ item_id: pho, quantity: 1, choices: ["size/large"] }]),
      ),
    ).toBe("options_changed");
    await setOptions(pho, OPTIONS);
  });

  it("shows the guest what they ordered, from their own code only", async () => {
    const [placed] = await order([
      { item_id: pho, quantity: 1, choices: ["size/large"], note: "nóng" },
    ]);
    const look = (code: string) =>
      database.as<Record<string, unknown>>(
        null,
        "select * from public.menu_order_status($1, $2)",
        [code, [placed.id]],
      );
    const [seen] = await look(token);
    expect(seen).toMatchObject({
      number: placed.number,
      status: "new",
      total: 80_000,
      cancel_reason: null,
      lines: [
        {
          name: "Beef pho",
          quantity: 1,
          price: 80_000,
          note: "nóng",
          choices: [{ name_vi: "Lớn", name: "대", price: 15_000 }],
        },
      ],
    });
    expect(await look("0".repeat(32))).toEqual([]);
  });

  it("still takes the requests of a cart kept from before", async () => {
    const [placed] = await order([
      { item_id: plain, quantity: 1, options: ["no_onion"] },
    ]);
    expect(placed.total).toBe(10_000);
  });
});
