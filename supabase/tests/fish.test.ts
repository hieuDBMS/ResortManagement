// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createDatabase } from "./database";

/**
 * What a phone at the pond may send, in whatever order and however often it arrives
 * (FR-W01 to FR-W14, ADR 0025).
 */

let database: Awaited<ReturnType<typeof createDatabase>>;
let manager: string;
let director: string;
let receptionist: string;
let housekeeper: string;

type Basket = {
  id: string;
  box_id: string;
  kg: number;
  first_kg?: number;
  weighed_at: number;
  deleted_at?: number | null;
  changed_ms: number;
};
type Box = { id: string; position: number } & Record<string, unknown>;
type Lot = { id: string; number: string } & Record<string, unknown>;
type Answer = {
  now: string;
  full: boolean;
  can_write: boolean;
  lot: Lot | null;
  boxes: Box[];
  baskets: Basket[];
};
type Patch = Record<string, unknown>;

/** Ids are chosen by the phone: any uuid will do. */
let made = 0;
const id = () => `00000000-0000-4000-8000-${String(++made).padStart(12, "0")}`;
/** 20/11/2026, 19:00 at the resort. */
const START = Date.UTC(2026, 10, 20, 12);

const basket = (box_id: string, kg: number, more: Partial<Basket> = {}) => {
  const at = START + made * 10_000;
  return { id: id(), box_id, kg, weighed_at: at, changed_ms: at, ...more };
};

async function sync(
  lot: string,
  sent: {
    since?: string | null;
    lot?: Patch;
    boxes?: Patch[];
    baskets?: Basket[];
  } = {},
  user = manager,
): Promise<Answer> {
  const json = (value: unknown) => (value ? JSON.stringify(value) : null);
  const rows = await database.as<{ r: Answer }>(
    user,
    "select public.sync_fish_lot($1, $2, $3, $4, $5) as r",
    [
      lot,
      sent.since ?? null,
      json(sent.lot),
      json(sent.boxes),
      json(sent.baskets),
    ],
  );
  return rows[0].r;
}

/** A lot with one box and these baskets in it. */
async function weigh(weights: number[], more: Patch = {}) {
  const lot = id();
  const box = id();
  const baskets = weights.map((kg) => basket(box, kg));
  await sync(lot, {
    lot: { lot_date: "2026-11-20", ...more },
    boxes: [{ id: box, position: 1 }],
    baskets,
  });
  return { lot, box, baskets };
}

const kgOf = (answer: Answer) =>
  answer.baskets
    .filter((row) => !row.deleted_at)
    .map((row) => row.kg)
    .sort((a, b) => a - b);

beforeAll(async () => {
  database = await createDatabase();
  manager = await database.createUser("quan-ly", "manager");
  director = await database.createUser("giam-doc", "director");
  receptionist = await database.createUser("le-tan", "receptionist");
  housekeeper = await database.createUser("buong-phong", "housekeeping");
}, 60_000);
afterAll(() => database.db.close());

describe("weighing", () => {
  it("creates the lot, its box and the baskets in one call, with a number", async () => {
    const lot = id();
    const box = id();
    const answer = await sync(lot, {
      lot: { lot_date: "2026-11-20", buyer_name: " Anh Tư ", box_size: 450 },
      boxes: [{ id: box, position: 1 }],
      baskets: [basket(box, 15.5), basket(box, 20)],
    });
    expect(answer.lot).toMatchObject({
      buyer_name: "Anh Tư",
      box_rule: "kg",
      box_size: 450,
      closed_at: null,
      income: null,
    });
    expect(answer.lot?.number).toMatch(/^CC-2611-\d{4}$/);
    expect(answer.boxes).toMatchObject([{ id: box, position: 1, grade: "a" }]);
    expect(kgOf(answer)).toEqual([15.5, 20]);
  });

  it("gives the same book when everything is sent twice", async () => {
    const { lot, box, baskets } = await weigh([12, 13]);
    const again = {
      lot: { lot_date: "2026-11-20" },
      boxes: [{ id: box, position: 1 }],
      baskets,
    };
    const before = await sync(lot);
    await sync(lot, again);
    const after = await sync(lot, again);
    expect(after.lot).toEqual(before.lot);
    expect(kgOf(after)).toEqual([12, 13]);
    const { rows } = await database.db.query(
      "select 1 from public.audit_log where row_id = any ($1)",
      [[...baskets.map((row) => row.id), box]],
    );
    expect(rows).toHaveLength(0);
  });

  it("keeps the later of two versions of a basket, whichever comes first", async () => {
    const { lot, baskets } = await weigh([15]);
    const [old] = baskets;
    const corrected = { ...old, kg: 25, changed_ms: old.changed_ms + 2 };
    const late = { ...old, kg: 18, changed_ms: old.changed_ms + 1 };
    await sync(lot, { baskets: [corrected] });
    const answer = await sync(lot, { baskets: [late] });
    // What was typed first is kept, so that a corrected weight can be told.
    expect(answer.baskets).toMatchObject([{ kg: 25, first_kg: 15 }]);
  });

  it("takes a basket out of the count and brings it back", async () => {
    const { lot, baskets } = await weigh([15, 16]);
    const [first] = baskets;
    const gone = {
      ...first,
      deleted_at: START + 1,
      changed_ms: first.changed_ms + 1,
    };
    expect(kgOf(await sync(lot, { baskets: [gone] }))).toEqual([16]);
    const back = { ...first, changed_ms: first.changed_ms + 2 };
    expect(kgOf(await sync(lot, { baskets: [back] }))).toEqual([15, 16]);
  });

  it("changes only the fields that were sent", async () => {
    const { lot, box } = await weigh([15], {
      buyer_name: "Chị Sáu",
      tare_kg: 1.5,
    });
    await sync(lot, { lot: { box_size: 600 } });
    await sync(lot, { boxes: [{ id: box, trader_kg: 14.5 }] });
    const answer = await sync(lot, {
      lot: { buyer_name: null },
      boxes: [{ id: box, grade: "b", price: 9000 }],
    });
    expect(answer.lot).toMatchObject({
      buyer_name: null,
      tare_kg: 1.5,
      box_size: 600,
    });
    expect(answer.boxes).toMatchObject([
      { position: 1, grade: "b", price: 9000, trader_kg: 14.5 },
    ]);
  });

  it("never takes the number, the income or the times of a lot from a phone", async () => {
    const { lot } = await weigh([15]);
    const { lot: before } = await sync(lot);
    const { lot: after } = await sync(lot, {
      lot: {
        id: id(),
        number: "CC-1",
        created_at: "2020-01-01",
        reset_at: "2020-01-01",
      },
    });
    expect(after).toEqual(before);
  });

  it("answers a phone that asks again with what is new, and all of it the first time", async () => {
    const { lot, box } = await weigh([15, 16, 17]);
    const first = await sync(lot);
    expect(first.full).toBe(true);
    expect(first.baskets).toHaveLength(3);
    // Older than the half minute that is always sent again.
    await database.db.exec(
      "alter table public.fish_baskets disable trigger fish_baskets_updated_at",
    );
    await database.db.query(
      "update public.fish_baskets set updated_at = now() - interval '1 hour' where box_id = $1",
      [box],
    );
    await database.db.exec(
      "alter table public.fish_baskets enable trigger fish_baskets_updated_at",
    );
    const next = basket(box, 21);
    await sync(lot, { baskets: [next] });
    const second = await sync(lot, { since: first.now });
    expect(second.full).toBe(false);
    expect(second.baskets.map((row) => row.id)).toEqual([next.id]);
    expect(second.baskets[0]).toEqual({
      id: next.id,
      box_id: box,
      kg: 21,
      weighed_at: next.weighed_at,
      changed_ms: next.changed_ms,
    });
  });

  it("says so when the lot is not on the server", async () => {
    const lot = id();
    expect(await sync(lot)).toMatchObject({
      lot: null,
      full: true,
      baskets: [],
    });
    await expect(sync(lot, { boxes: [{ id: id() }] })).rejects.toThrow(
      /không còn trên máy chủ/,
    );
  });

  it("refuses weights and prices that cannot be", async () => {
    const { lot, box } = await weigh([15]);
    await expect(sync(lot, { baskets: [basket(box, 0)] })).rejects.toThrow();
    await expect(sync(lot, { baskets: [basket(box, 5001)] })).rejects.toThrow();
    for (const pricing of [
      { mode: "grade", grades: [] },
      { mode: "free", grades: [{ id: "a", name: "Cá" }] },
      { mode: "grade", grades: [{ id: "a", name: " " }] },
      { mode: "grade", grades: [{ id: "a", name: "Cá", price: -1 }] },
      { mode: "ratio", grades: [{ id: "a", name: "Cá", pct: 101 }] },
      { mode: "lump", grades: [{ id: "a", name: "Cá" }], lump: "nhiều" },
    ]) {
      await expect(
        sync(lot, { lot: { pricing } }),
        JSON.stringify(pricing),
      ).rejects.toThrow(/fish_lots_pricing_check/);
    }
  });

  it("keeps whether the fractions of a kilo are paid for (FR-W06)", async () => {
    const { lot } = await weigh([15.5]);
    const grades = [{ id: "a", name: "Cá đạt", price: 30_000 }];
    const pricing = { mode: "grade", grades, exact: true };
    await sync(lot, { lot: { pricing } });
    expect((await sync(lot)).lot).toMatchObject({ pricing });
  });
});

describe("a closed lot", () => {
  it("takes the last baskets together with the closing, also when they are sent again", async () => {
    const { lot, box } = await weigh([15]);
    const last = {
      lot: { closed_at: "2026-11-20T16:00:00Z" },
      baskets: [basket(box, 19)],
    };
    await sync(lot, last);
    const answer = await sync(lot, last);
    expect(kgOf(answer)).toEqual([15, 19]);
    expect(answer.lot?.closed_at).toBeTruthy();
  });

  it("refuses weights, boxes and prices until it is opened again", async () => {
    const { lot, box, baskets } = await weigh([15]);
    await sync(lot, { lot: { closed_at: "2026-11-20T16:00:00Z" } });
    const closed = /Đợt cân đã chốt/;
    const extra = basket(box, 30);
    await expect(sync(lot, { baskets: [extra] })).rejects.toThrow(closed);
    await expect(
      sync(lot, {
        baskets: [{ ...baskets[0], kg: 14, changed_ms: START + 1e9 }],
      }),
    ).rejects.toThrow(closed);
    await expect(
      sync(lot, { boxes: [{ id: box, price: 5000 }] }),
    ).rejects.toThrow(closed);
    await expect(sync(lot, { lot: { shrink_pct: 3 } })).rejects.toThrow(closed);

    // What is not weight or price may still be written down.
    const noted = await sync(lot, {
      lot: { note: "Lấy tiền sáng mai" },
      boxes: [{ id: box, trader_baskets: 1, trader_kg: 15 }],
    });
    expect(noted.lot?.note).toBe("Lấy tiền sáng mai");
    expect(noted.boxes).toMatchObject([{ trader_baskets: 1, trader_kg: 15 }]);

    const opened = await sync(lot, {
      lot: { closed_at: null, shrink_pct: 3 },
      baskets: [extra],
    });
    expect(kgOf(opened)).toEqual([15, 30]);
  });
});

describe("splitting and joining", () => {
  it("moves boxes to a new lot that starts with the same trader and prices", async () => {
    const { lot, box } = await weigh([15], {
      buyer_name: "Anh Ba",
      shrink_pct: 2,
    });
    const second = id();
    const moved = basket(second, 40);
    const before = await sync(lot, {
      boxes: [{ id: second, position: 2 }],
      baskets: [moved],
    });
    const created = id();
    const split = () =>
      database.as(manager, "select public.split_fish_lot($1, $2, $3)", [
        lot,
        [second],
        created,
      ]);
    await split();
    await split();

    // A phone that still shows both boxes is told to read everything again.
    const old = await sync(lot, { since: before.now });
    expect(old.full).toBe(true);
    expect(old.boxes.map((row) => row.id)).toEqual([box]);
    const fresh = await sync(created);
    expect(fresh.lot).toMatchObject({
      buyer_name: "Anh Ba",
      shrink_pct: 2,
      lot_date: "2026-11-20",
    });
    expect(fresh.lot?.number).not.toBe(old.lot?.number);
    expect(kgOf(fresh)).toEqual([40]);

    // A basket that another phone weighed into the moved box goes where the box is.
    await sync(lot, { baskets: [basket(second, 41)] });
    expect(kgOf(await sync(created))).toEqual([40, 41]);
  });

  it("puts one lot behind another and sets the empty one aside", async () => {
    const grades = (...names: string[]) => ({
      mode: "grade",
      grades: names.map((name, i) => ({ id: "abc"[i], name, price: 1000 })),
    });
    const first = await weigh([10], { pricing: grades("Cá đạt"), advance: 5 });
    const second = await weigh([20], {
      lot_date: "2026-11-21",
      pricing: grades("Cá đạt", "Cá nhỏ"),
      advance: 7,
    });
    await sync(second.lot, { boxes: [{ id: second.box, grade: "b" }] });
    await database.as(manager, "select public.merge_fish_lots($1, $2)", [
      second.lot,
      first.lot,
    ]);
    const joined = await sync(first.lot);
    expect(joined.lot).toMatchObject({ advance: 12, lot_date: "2026-11-20" });
    expect(kgOf(joined)).toEqual([10, 20]);
    const boxes = [...joined.boxes].sort((a, b) => a.position - b.position);
    expect(boxes.map((row) => row.id)).toEqual([first.box, second.box]);
    // "Cá nhỏ" is not a grade of the first lot.
    expect(boxes[1].grade).toBe("a");
    const empty = await sync(second.lot);
    expect(empty.lot?.deleted_at).toBeTruthy();
    expect(empty.boxes).toEqual([]);
  });

  it("leaves a closed lot alone", async () => {
    const closed = await weigh([10], { closed_at: "2026-11-20T16:00:00Z" });
    const open = await weigh([10]);
    await expect(
      database.as(manager, "select public.split_fish_lot($1, $2, $3)", [
        closed.lot,
        [closed.box],
        id(),
      ]),
    ).rejects.toThrow(/đã chốt/);
    await expect(
      database.as(manager, "select public.merge_fish_lots($1, $2)", [
        closed.lot,
        open.lot,
      ]),
    ).rejects.toThrow(/đã chốt/);
  });
});

describe("the income of a lot", () => {
  const record = (lotId: string, amount = 500_000) =>
    database.as(
      manager,
      `insert into public.incomes
          (id, income_date, category_id, amount, payment_method_id, account_id, description)
        select $1, '2026-11-20', c.id, $2, p.id, a.id, 'Bán cá'
          from public.income_categories c, public.payment_methods p, public.money_accounts a
          where c.book = 'fish' and a.book = 'fish'
        limit 1`,
      [lotId, amount],
    );

  it("is tied to the lot by the statement that saves it, and let go when it is deleted", async () => {
    const { lot } = await weigh([15]);
    await record(lot);
    expect((await sync(lot)).lot?.income).toMatchObject({
      id: lot,
      amount: 500_000,
      income_date: "2026-11-20",
    });
    await expect(record(lot)).rejects.toThrow(/incomes_pkey/);
    await database.as(manager, "delete from public.incomes where id = $1", [
      lot,
    ]);
    const { lot: after } = await sync(lot);
    expect(after).toMatchObject({ income_id: null, income: null });
  });

  it("can be one that was recorded before", async () => {
    const { lot } = await weigh([15]);
    const income = id();
    await record(income, 750_000);
    const { lot: tied } = await sync(lot, { lot: { income_id: income } });
    expect(tied?.income).toMatchObject({ id: income, amount: 750_000 });
    const { lot: loose } = await sync(lot, { lot: { income_id: null } });
    expect(loose?.income).toBeNull();
  });
});

describe("the list of lots", () => {
  it("adds up the boxes that have fish in them, the newest lot first", async () => {
    const { lot, box, baskets } = await weigh([15.5, 20, 9], {
      lot_date: "2026-12-30",
    });
    const empty = id();
    await sync(lot, {
      boxes: [{ id: empty, position: 2 }],
      baskets: [{ ...baskets[2], deleted_at: START, changed_ms: START + 1e9 }],
    });
    const rows = await database.as<{ r: Array<Lot & { boxes: Patch[] }> }>(
      receptionist,
      "select public.fish_book() as r",
    );
    expect(rows[0].r[0].id).toBe(lot);
    expect(rows[0].r[0].boxes).toMatchObject([
      { id: box, baskets: 2, kg: 35.5, grade: "a" },
    ]);
  });
});

describe("who may do what", () => {
  it("lets those who may read incomes follow, and only managers write", async () => {
    const { lot, box } = await weigh([15]);
    for (const user of [director, receptionist]) {
      const answer = await sync(lot, {}, user);
      expect(answer.can_write).toBe(false);
      expect(kgOf(answer)).toEqual([15]);
      await expect(
        sync(lot, { baskets: [basket(box, 15)] }, user),
      ).rejects.toThrow(/Chỉ quản lý/);
      await expect(
        database.as(user, "select public.split_fish_lot($1, $2, $3)", [
          lot,
          [box],
          id(),
        ]),
      ).rejects.toThrow(/Chỉ quản lý/);
      await expect(
        database.as(user, "select public.merge_fish_lots($1, $2)", [lot, lot]),
      ).rejects.toThrow(/Chỉ quản lý/);
    }
    expect((await sync(lot)).can_write).toBe(true);
  });

  it("shows nothing to anybody else", async () => {
    const { lot } = await weigh([15]);
    await expect(sync(lot, {}, housekeeper)).rejects.toThrow(/không có quyền/);
    const book = await database.as<{ r: unknown[] }>(
      housekeeper,
      "select public.fish_book() as r",
    );
    expect(book[0].r).toEqual([]);
    await expect(
      database.as(null, "select public.fish_book()"),
    ).rejects.toThrow(/permission denied/);
    await expect(
      database.as(null, "select public.sync_fish_lot($1)", [lot]),
    ).rejects.toThrow(/permission denied/);
  });

  it("refuses writing around the functions, also to a manager", async () => {
    const { lot, box } = await weigh([15]);
    for (const sql of [
      `update public.fish_lots set shrink_pct = 1 where id = '${lot}'`,
      `delete from public.fish_lots where id = '${lot}'`,
      `delete from public.fish_boxes where id = '${box}'`,
      `delete from public.fish_baskets where box_id = '${box}'`,
    ]) {
      await expect(database.as(manager, sql), sql).rejects.toThrow(
        /permission denied/,
      );
    }
  });

  it("writes down who corrected or took out a basket", async () => {
    const { lot, baskets } = await weigh([15]);
    await sync(lot, {
      baskets: [{ ...baskets[0], kg: 51, changed_ms: START + 1e9 }],
    });
    const { rows } = await database.db.query<{
      actor: string;
      old_data: { kg: number };
      new_data: { kg: number };
    }>("select * from public.audit_log where row_id = $1", [baskets[0].id]);
    expect(rows).toMatchObject([
      { actor: manager, old_data: { kg: 15 }, new_data: { kg: 51 } },
    ]);
  });
});
