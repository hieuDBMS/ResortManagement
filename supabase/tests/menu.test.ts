// @vitest-environment node
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createDatabase } from "./database";

/** Guests order from a QR code without an account (FR-Q03, FR-Q05, ADR 0021). */

let database: Awaited<ReturnType<typeof createDatabase>>;
let manager: string;
let receptionist: string;
let housekeeping: string;
let director: string;
let token: string;
let pho: string;
let soldOut: string;

type Placed = { id: string; number: number; total: number; status: string };

const order = (
  lines: unknown,
  options: { token?: string; requestId?: string; note?: string } = {},
) =>
  database.as<Placed>(
    null,
    "select * from public.place_menu_order($1, $2, $3::jsonb, $4, 'ko', 'KRW', 'Min-jun')",
    [
      options.token ?? token,
      options.requestId ?? randomUUID(),
      JSON.stringify(lines),
      options.note ?? null,
    ],
  );

const hintOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
    return "no error";
  } catch (error) {
    return (error as { hint?: string }).hint ?? String(error);
  }
};

beforeAll(async () => {
  database = await createDatabase();
  manager = await database.createUser("quan-ly", "manager");
  receptionist = await database.createUser("le-tan", "receptionist");
  housekeeping = await database.createUser("buong", "housekeeping");
  director = await database.createUser("sep", "director");
  // These tests use a small menu of their own, not the restaurant's (menu-dishes.test.ts).
  await database.db.exec(
    "delete from public.menu_items; delete from public.menu_categories;",
  );

  const [category] = await database.as<{ id: string }>(
    manager,
    `insert into public.menu_categories (name) values ('{"vi":"Món chính","en":"Mains"}') returning id`,
  );
  const items = await database.as<{ id: string }>(
    manager,
    `insert into public.menu_items (category_id, name, price, is_available) values
        ($1, '{"vi":"Phở bò","en":"Beef pho","ko":"소고기 쌀국수"}', 65000, true),
        ($1, '{"vi":"Bánh xèo"}', 50000, false)
      returning id`,
    [category.id],
  );
  [pho, soldOut] = items.map((item) => item.id);
  const [place] = await database.as<{ token: string }>(
    manager,
    "insert into public.menu_places (kind, label) values ('table', '5') returning token",
  );
  token = place.token;
}, 60_000);
afterAll(() => database.db.close());

describe("the menu", () => {
  it("is public, but not the codes of the tables", async () => {
    const items = await database.as(null, "select * from public.menu_items");
    expect(items).toHaveLength(2);
    await expect(
      database.as(null, "select * from public.menu_places"),
    ).rejects.toThrow("permission denied");
  });

  it("hides what is taken off the menu from guests", async () => {
    await database.as(
      manager,
      "update public.menu_items set is_active = false where id = $1",
      [soldOut],
    );
    expect(await database.as(null, "select id from public.menu_items")).toEqual(
      [{ id: pho }],
    );
    // Staff still see it, to put it back.
    expect(
      await database.as(receptionist, "select id from public.menu_items"),
    ).toHaveLength(2);
    await database.as(
      manager,
      "update public.menu_items set is_active = true where id = $1",
      [soldOut],
    );
  });

  it("is kept by managers only", async () => {
    for (const user of [receptionist, director, null]) {
      await expect(
        database.as(
          user,
          `insert into public.menu_categories (name) values ('{"vi":"Lẩu"}')`,
        ),
      ).rejects.toThrow();
    }
    // A policy hides the row instead of refusing: nothing changes.
    await database.as(
      receptionist,
      "update public.menu_items set price = 1 where id = $1",
      [pho],
    );
    const [{ price }] = await database.as<{ price: number }>(
      manager,
      "select price from public.menu_items where id = $1",
      [pho],
    );
    expect(price).toBe(65000);
  });

  it("needs a Vietnamese name and two-letter languages", async () => {
    const bad = [`'{"en":"Pho"}'`, `'{"vi":""}'`, `'{"vi":"Phở","eng":"x"}'`];
    for (const name of bad) {
      await expect(
        database.as(
          manager,
          `insert into public.menu_categories (name) values (${name})`,
        ),
      ).rejects.toThrow();
    }
  });
});

describe("a guest's order", () => {
  it("knows the table of a QR code, and nothing for a wrong one", async () => {
    expect(
      await database.as(null, "select * from public.menu_place($1)", [token]),
    ).toEqual([{ kind: "table", label: "5", ordering_open: true }]);
    expect(
      await database.as(null, "select * from public.menu_place('nope')"),
    ).toEqual([]);
  });

  it("takes the prices from the menu, not from the guest", async () => {
    const [placed] = await order([
      { item_id: pho, quantity: 2, price: 1, options: ["no_onion"] },
    ]);
    expect(placed).toMatchObject({ number: 1, total: 130000, status: "new" });
    const [saved] = await database.as<{
      lines: unknown[];
      place_label: string;
      language: string;
      currency: string;
      guest_name: string;
    }>(
      receptionist,
      "select lines, place_label, language, currency, guest_name from public.menu_orders where id = $1",
      [placed.id],
    );
    expect(saved).toMatchObject({
      place_label: "5",
      language: "ko",
      currency: "KRW",
      guest_name: "Min-jun",
    });
    expect(saved.lines).toEqual([
      {
        item_id: pho,
        name_vi: "Phở bò",
        name: "소고기 쌀국수",
        quantity: 2,
        price: 65000,
        options: ["no_onion"],
        choices: [],
        note: null,
      },
    ]);
  });

  it("records an order sent twice once", async () => {
    const requestId = randomUUID();
    const [first] = await order([{ item_id: pho, quantity: 1 }], {
      requestId,
    });
    const [again] = await order([{ item_id: pho, quantity: 1 }], {
      requestId,
    });
    expect(again.id).toBe(first.id);
    expect(first.number).toBe(2);
  });

  it("refuses what cannot be cooked or read", async () => {
    expect(await hintOf(order([{ item_id: soldOut, quantity: 1 }]))).toBe(
      "item_unavailable",
    );
    expect(await hintOf(order([{ item_id: randomUUID(), quantity: 1 }]))).toBe(
      "item_unavailable",
    );
    for (const lines of [
      [],
      [{ item_id: pho, quantity: 0 }],
      [{ item_id: pho, quantity: 21 }],
      [{ item_id: pho, quantity: "two" }],
      [{ item_id: "x", quantity: 1 }],
      [{ item_id: pho, quantity: 1, options: ["free_beer"] }],
      { item_id: pho },
    ]) {
      expect(await hintOf(order(lines))).toBe("lines_invalid");
    }
    expect(
      await hintOf(order([{ item_id: pho, quantity: 1 }], { token: "nope" })),
    ).toBe("place_unknown");
  });

  it("is not taken while the kitchen is closed", async () => {
    await database.as(
      manager,
      "update public.menu_settings set ordering_open = false",
    );
    expect(await hintOf(order([{ item_id: pho, quantity: 1 }]))).toBe(
      "ordering_closed",
    );
    await database.as(
      manager,
      "update public.menu_settings set ordering_open = true",
    );
  });

  it("stops a flood of orders from one code", async () => {
    const [place] = await database.as<{ token: string }>(
      manager,
      "insert into public.menu_places (kind, label) values ('room', '101') returning token",
    );
    for (let i = 0; i < 60; i++) {
      await order([{ item_id: pho, quantity: 1 }], { token: place.token });
    }
    expect(
      await hintOf(
        order([{ item_id: pho, quantity: 1 }], { token: place.token }),
      ),
    ).toBe("too_many");
  });

  it("shows a guest only the orders of their own code", async () => {
    const [placed] = await order([{ item_id: pho, quantity: 1 }]);
    const status = (code: string) =>
      database.as(null, "select * from public.menu_order_status($1, $2)", [
        code,
        [placed.id],
      ]);
    expect(await status(token)).toHaveLength(1);
    const [other] = await database.as<{ token: string }>(
      manager,
      "select token from public.menu_places where label = '101'",
    );
    expect(await status(other.token)).toEqual([]);
    await expect(
      database.as(null, "select * from public.menu_orders"),
    ).rejects.toThrow("permission denied");
  });
});

describe("the kitchen", () => {
  const setStatus = (
    user: string,
    id: string,
    status: string,
    reason: string | null = null,
  ) =>
    database.as<{ status: string; printed_at: string | null }>(
      user,
      "select * from public.set_menu_order_status($1, $2, $3)",
      [id, status, reason],
    );

  it("is run by managers and receptionists", async () => {
    const [placed] = await order([{ item_id: pho, quantity: 1 }]);
    const [printed] = await setStatus(receptionist, placed.id, "printed");
    expect(printed.printed_at).not.toBeNull();
    await expect(setStatus(housekeeping, placed.id, "done")).rejects.toThrow();
    await expect(setStatus(director, placed.id, "done")).rejects.toThrow();
    expect((await setStatus(manager, placed.id, "done"))[0].status).toBe(
      "done",
    );
    // Nobody writes an order directly.
    await expect(
      database.as(
        manager,
        "update public.menu_orders set total = 1 where id = $1",
        [placed.id],
      ),
    ).rejects.toThrow("permission denied");
  });

  it("gives a new order to one printer only", async () => {
    const [placed] = await order([{ item_id: pho, quantity: 1 }]);
    const claim = (user: string) =>
      database.as<{ claimed: boolean }>(
        user,
        "select public.claim_menu_order($1) as claimed",
        [placed.id],
      );
    expect((await claim(receptionist))[0].claimed).toBe(true);
    expect((await claim(manager))[0].claimed).toBe(false);
    await expect(claim(housekeeping)).rejects.toThrow();
  });

  it("marks a dish sold out and pauses orders, also at reception", async () => {
    await database.as(
      receptionist,
      "select public.set_menu_item_available($1, false)",
      [pho],
    );
    expect(await hintOf(order([{ item_id: pho, quantity: 1 }]))).toBe(
      "item_unavailable",
    );
    await database.as(
      receptionist,
      "select public.set_menu_item_available($1, true)",
      [pho],
    );
    await database.as(
      receptionist,
      "select public.set_menu_ordering_open(false)",
    );
    expect(
      (
        await database.as<{ ordering_open: boolean }>(
          null,
          "select * from public.menu_place($1)",
          [token],
        )
      )[0].ordering_open,
    ).toBe(false);
    await database.as(manager, "select public.set_menu_ordering_open(true)");
    for (const user of [housekeeping, director]) {
      await expect(
        database.as(user, "select public.set_menu_ordering_open(false)"),
      ).rejects.toThrow();
    }
  });

  it("cancels only with a reason", async () => {
    const [placed] = await order([{ item_id: pho, quantity: 1 }]);
    expect(await hintOf(setStatus(manager, placed.id, "cancelled"))).toBe(
      "reason_missing",
    );
    expect(
      (await setStatus(manager, placed.id, "cancelled", "Khách đổi ý"))[0]
        .status,
    ).toBe("cancelled");
  });
});
