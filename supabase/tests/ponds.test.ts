// @vitest-environment node
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { CropBoard } from "@/lib/ponds/types";

import { createDatabase } from "./database";

/** The log of a pond, from its preparation to the sale (FR-N01 to FR-N11, ADR 0034). */

let database: Awaited<ReturnType<typeof createDatabase>>;
let manager: string;
let director: string;
let housekeeper: string;

beforeAll(async () => {
  database = await createDatabase();
  manager = await database.createUser("quan-ly", "manager");
  director = await database.createUser("giam-doc", "director");
  housekeeper = await database.createUser("buong-phong", "housekeeping");
}, 60_000);
afterAll(() => database.db.close());

const addPond = async (name: string) =>
  (
    await database.as<{ id: string }>(
      manager,
      "insert into public.fish_ponds (name, area_m2) values ($1, 3000) returning id",
      [name],
    )
  )[0].id;

const addCrop = async (pond: string, stocked: string | null = "2027-01-10") =>
  (
    await database.as<{ id: string }>(
      manager,
      `insert into public.fish_crops
        (pond_id, started_on, stocked_on, stocked_count, stocked_grams)
      values ($1, '2027-01-01', $2::date, case when $2 is null then null else 6000 end,
              case when $2 is null then null else 5 end)
      returning id`,
      [pond, stocked],
    )
  )[0].id;

const write = (
  crop: string,
  kind: string,
  day: string,
  more: Record<string, unknown> = {},
  user = manager,
) => {
  const row: Record<string, unknown> = { crop_id: crop, kind, day, ...more };
  const names = Object.keys(row);
  return database.as<{ id: string }>(
    user,
    `insert into public.fish_entries (${names.join(", ")})
      values (${names.map((_, i) => `$${i + 1}`).join(", ")}) returning id`,
    Object.values(row),
  );
};

const board = async (crop: string | null = null, user = manager) =>
  (
    await database.as<{ board: CropBoard[] }>(
      user,
      "select public.fish_crop_board($1) as board",
      [crop],
    )
  )[0].board;

describe("ponds and crops", () => {
  it("keeps one crop at a time in a pond", async () => {
    const pond = await addPond("Ao một vụ");
    const crop = await addCrop(pond);
    await expect(addCrop(pond)).rejects.toThrow(/fish_crops_open_idx/);
    await database.as(
      manager,
      "update public.fish_crops set ended_on = '2027-07-01' where id = $1",
      [crop],
    );
    await expect(addCrop(pond)).resolves.toBeTruthy();
  });

  it("does not take the same name twice, nor delete a pond that has crops", async () => {
    const pond = await addPond("Ao trùng tên");
    await expect(addPond(" ao TRÙNG tên ")).rejects.toThrow(/fish_ponds_name/);
    await addCrop(pond);
    await expect(
      database.as(manager, "delete from public.fish_ponds where id = $1", [
        pond,
      ]),
    ).rejects.toThrow(/foreign key/);
  });

  it("knows the number and the size of the young fish, or neither", async () => {
    const pond = await addPond("Ao thả thiếu");
    await expect(
      database.as(
        manager,
        `insert into public.fish_crops (pond_id, started_on, stocked_on)
          values ($1, '2027-01-01', '2027-01-10')`,
        [pond],
      ),
    ).rejects.toThrow(/fish_crops_stocked_whole/);
  });
});

describe("the log", () => {
  let crop: string;
  beforeAll(async () => {
    crop = await addCrop(await addPond("Ao nhật ký"));
  });

  it("refuses what cannot have happened", async () => {
    await expect(
      write(crop, "note", "2026-12-31", { note: "Sớm quá" }),
    ).rejects.toThrow(/trước khi bắt đầu vụ nuôi \(01\/01\/2027\)/);
    await expect(
      write(crop, "feed", "2027-01-09", { item: "Cám", amount: 5, unit: "kg" }),
    ).rejects.toThrow(/chưa thả cá giống/);
  });

  it("asks each kind for what it is about", async () => {
    for (const [kind, more] of [
      ["feed", { item: "Cám 35% đạm" }],
      ["water", {}],
      ["loss", {}],
      ["sample", { fish_count: 30 }],
      ["cost", { item: "Tiền điện" }],
      ["note", {}],
      // Only a medicine keeps fish from being sold.
      ["treatment", { item: "Vôi", withdrawal_days: 3 }],
      // An amount says of what.
      ["treatment", { item: "Vôi", amount: 30 }],
    ] as const) {
      await expect(write(crop, kind, "2027-01-12", more)).rejects.toThrow(
        /fish_entries_/,
      );
    }
  });

  it("adds up meals, dead fish, money and the last readings", async () => {
    const feed = { item: "Cám 35% đạm", unit: "kg" };
    await write(crop, "feed", "2027-01-12", { ...feed, amount: 2.5 });
    await write(crop, "feed", "2027-01-12", {
      ...feed,
      amount: 3,
      unit_price: 20000,
    });
    await write(crop, "loss", "2027-01-13", { fish_count: 40 });
    await write(crop, "treatment", "2027-01-13", {
      item: "Thay nước",
      step: "change-water",
      amount: 30,
      unit: "%",
    });
    await write(crop, "water", "2027-01-12", { at: "07:30", ph: 6.4 });
    await write(crop, "water", "2027-01-12", { at: "16:30", ph: 7.1, iron: 1 });
    await write(crop, "sample", "2027-01-25", {
      fish_count: 50,
      amount: 0.8,
      unit: "kg",
    });

    const [now] = await board(crop);
    expect(now.totals.feed).toMatchObject({
      entries: 2,
      kg: 5.5,
      money: 60000,
      unpriced: 1,
      last_day: "2027-01-12",
    });
    expect(now.totals.loss?.fish).toBe(40);
    // A share of the water has no price to miss.
    expect(now.totals.treatment?.unpriced).toBe(0);
    expect(now.days).toEqual([
      { day: "2027-01-12", feed: 5.5, dead: 0 },
      { day: "2027-01-13", feed: 0, dead: 40 },
    ]);
    expect(now.water.map(({ ph }) => ph)).toEqual([6.4, 7.1]);
    expect(now.latest.ph).toEqual({
      value: 7.1,
      day: "2027-01-12",
      at: "16:30:00",
    });
    expect(now.latest.iron?.value).toBe(1);
    expect(now.samples).toEqual([{ day: "2027-01-25", fish: 50, kg: 0.8 }]);
    expect(now.care).toEqual([
      expect.objectContaining({ step: "change-water", day: "2027-01-13" }),
    ]);
  });

  it("stays as it is after the crop, until it is opened again", async () => {
    const other = await addCrop(await addPond("Ao đã xong"));
    await write(other, "note", "2027-02-01", { note: "Cá khỏe" });
    const end = (day: string | null) =>
      database.as(
        manager,
        "update public.fish_crops set ended_on = $2 where id = $1",
        [other, day],
      );
    await expect(end("2027-01-20")).rejects.toThrow(/sau ngày kết thúc/);
    await end("2027-06-01");
    await expect(
      write(other, "note", "2027-02-02", { note: "Muộn" }),
    ).rejects.toThrow(/đã kết thúc/);
    await expect(
      database.as(manager, "delete from public.fish_entries"),
    ).rejects.toThrow(/đã kết thúc/);
    await end(null);
    await write(other, "note", "2027-02-02", { note: "Mở lại" });
    // The crop takes its log with it, also when it has ended.
    await end("2027-06-01");
    await database.as(manager, "delete from public.fish_crops where id = $1", [
      other,
    ]);
    expect(await board(other)).toEqual([]);
  });

  it("does not move the stocking past what was fed already", async () => {
    await expect(
      database.as(
        manager,
        "update public.fish_crops set stocked_on = '2027-01-15' where id = $1",
        [crop],
      ),
    ).rejects.toThrow(/trước ngày thả này/);
  });

  it("ties a lot of the weighing book to one crop only", async () => {
    const lot = randomUUID();
    await database.as(
      manager,
      "select public.sync_fish_lot($1, null, $2::jsonb)",
      [lot, JSON.stringify({ lot_date: "2027-06-01" })],
    );
    await write(crop, "harvest", "2027-06-01", { lot_id: lot });
    const other = await addCrop(await addPond("Ao khác"));
    await expect(
      write(other, "harvest", "2027-06-01", { lot_id: lot }),
    ).rejects.toThrow(/fish_entries_lot_id_key/);
    const [now] = await board(crop);
    expect(now.harvests).toEqual([
      expect.objectContaining({ lot_id: lot, kg: null }),
    ]);
  });
});

describe("who may do what", () => {
  it("lets a director read and only managers write", async () => {
    const [{ crop }] = await board();
    expect((await board(crop.id, director)).length).toBe(1);
    await expect(
      write(crop.id, "note", "2027-02-01", { note: "Thử" }, director),
    ).rejects.toThrow(/row-level security/);
    expect(await board(null, housekeeper)).toEqual([]);
    await expect(
      database.as(null, "select * from public.fish_entries"),
    ).rejects.toThrow(/permission denied/);
  });
});
