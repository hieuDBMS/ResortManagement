import { describe, expect, it } from "vitest";

import { rangeScale } from "@/lib/chart";
import {
  parseEnd,
  parseEntry,
  parsePond,
  parseStart,
  parseStocking,
  readNumber,
} from "@/lib/ponds/forms";
import {
  byDay,
  entryLine,
  gramsText,
  itemsUsed,
  lastOf,
  logbookOf,
} from "@/lib/ponds/log";
import type { Entry, EntryKind } from "@/lib/ponds/types";

const CROP = "00000000-0000-4000-8000-0000000000c1";
const TODAY = "2027-03-11";

const formOf = (values: Record<string, string>) => {
  const form = new FormData();
  for (const [name, value] of Object.entries(values)) form.set(name, value);
  return form;
};

let next = 0;
const entry = (
  kind: EntryKind,
  day: string,
  values: Partial<Entry> = {},
): Entry => ({
  id: String(++next),
  kind,
  day,
  updated_at: "2027-01-01T00:00:00Z",
  ...values,
});

describe("numbers as people type them", () => {
  it("takes a comma or a dot for decimals, and dots between thousands", () => {
    expect(readNumber("7,8")).toBe(7.8);
    expect(readNumber("7.8")).toBe(7.8);
    expect(readNumber("0.125")).toBe(0.125);
    expect(readNumber("1.500")).toBe(1500);
    expect(readNumber("12.500,5")).toBe(12500.5);
    expect(readNumber(" 3 000 ")).toBe(3000);
    expect(readNumber("7,8,1")).toBeNull();
    expect(readNumber("-3")).toBeNull();
    expect(readNumber("ít")).toBeNull();
  });
});

describe("forms of the log (FR-N04)", () => {
  const parse = (kind: string, values: Record<string, string> = {}) =>
    parseEntry(formOf({ kind, crop_id: CROP, day: TODAY, ...values }), TODAY);

  it("reads a meal", () => {
    expect(
      parse("feed", {
        at: "07:30",
        item: "Cám 30% đạm",
        amount: "12,5",
        unit_price: "18.500",
      }).data,
    ).toMatchObject({
      kind: "feed",
      day: TODAY,
      at: "07:30",
      item: "Cám 30% đạm",
      amount: 12.5,
      unit: "kg",
      unit_price: 18500,
      ph: null,
      fish_count: null,
    });
    expect(parse("feed").errors).toEqual({
      item: "Nhập loại thức ăn.",
      amount: "Nhập số kg.",
    });
  });

  it("leaves a missing price empty, never 0", () => {
    const values = { item: "Cám", amount: "5" };
    expect(parse("feed", values).data?.unit_price).toBeNull();
    expect(
      parse("feed", { ...values, unit_price: "0" }).data?.unit_price,
    ).toBeNull();
    expect(parse("cost", { item: "Tiền điện" }).errors?.unit_price).toBe(
      "Nhập số tiền.",
    );
  });

  it("keeps the readings that were taken, and refuses what no water has", () => {
    expect(parse("water", { ph: "6,4", iron: "1.2" }).data).toMatchObject({
      ph: 6.4,
      iron: 1.2,
      alkalinity: null,
      amount: null,
      unit: null,
    });
    expect(parse("water", { ph: "78" }).errors?.ph).toBe("Số đo chưa đúng.");
    expect(parse("water").errors?.form).toBe("Nhập ít nhất một số đo.");
  });

  it("does not write about tomorrow", () => {
    expect(parse("rain", { day: "2027-03-12" }).errors?.day).toBe(
      "Ngày này chưa tới.",
    );
    expect(parse("rain").data).toMatchObject({ kind: "rain", note: null });
  });

  it("takes kilos and price of a sale from the weighing book when there is a lot", () => {
    const lot = "00000000-0000-4000-8000-0000000000d1";
    expect(
      parse("harvest", { lot_id: lot, amount: "300", unit_price: "30000" })
        .data,
    ).toMatchObject({
      lot_id: lot,
      amount: null,
      unit: null,
      unit_price: null,
    });
    expect(parse("harvest", { amount: "300" }).data).toMatchObject({
      lot_id: null,
      amount: 300,
      unit: "kg",
      unit_price: null,
    });
  });

  it("has a unit only where there is an amount", () => {
    expect(
      parse("treatment", { item: "Thay nước", amount: "30", unit: "%" }).data,
    ).toMatchObject({ amount: 30, unit: "%" });
    expect(
      parse("treatment", { item: "Vi sinh", unit: "kg", step: "probiotic" })
        .data,
    ).toMatchObject({ amount: null, unit: null, step: "probiotic" });
  });
});

describe("forms of ponds and crops", () => {
  it("reads a pond", () => {
    expect(
      parsePond(formOf({ name: "Ao 1", area_m2: "3.000", depth_m: "1,5" }))
        .data,
    ).toEqual({
      name: "Ao 1",
      area_m2: 3000,
      depth_m: 1.5,
      acid: "heavy",
      note: null,
    });
    expect(Object.keys(parsePond(formOf({})).errors!)).toEqual([
      "name",
      "area_m2",
      "depth_m",
    ]);
  });

  it("reads the size of young fish in grams or as so many in a kilo", () => {
    const values = {
      stocked_on: "2027-01-10",
      stocked_count: "6.000",
      size: "125",
      size_unit: "per_kg",
      survival_pct: "85",
      target_grams: "600",
      seed_cost: "3000000",
    };
    expect(parseStocking(formOf(values), TODAY).data).toMatchObject({
      species: "Cá rô phi",
      stocked_count: 6000,
      stocked_grams: 8,
      seed_cost: 3_000_000,
      sale_price: null,
    });
    expect(
      parseStocking(formOf({ ...values, size_unit: "grams" }), TODAY).data
        ?.stocked_grams,
    ).toBe(125);
    expect(
      parseStocking(formOf({ ...values, size: "" }), TODAY).errors?.size,
    ).toBe("Nhập cỡ cá giống.");
  });

  it("starts and ends a crop on a day that has come", () => {
    expect(
      parseStart(formOf({ pond_id: CROP, started_on: TODAY }), TODAY).data,
    ).toEqual({ pond_id: CROP, species: "Cá rô phi", started_on: TODAY });
    expect(
      parseEnd(formOf({ ended_on: "2027-04-01" }), TODAY).errors?.ended_on,
    ).toBe("Ngày này chưa tới.");
  });
});

describe("the log in words", () => {
  it("says each kind of entry in one line", () => {
    const line = (kind: EntryKind, values: Partial<Entry>) =>
      entryLine(entry(kind, TODAY, values));
    expect(
      line("feed", {
        at: "07:30",
        item: "Cám 30%",
        amount: 12.5,
        unit: "kg",
        unit_price: 18000,
        note: "Ăn mạnh",
      }),
    ).toEqual({
      title: "Cho ăn 12,5 kg Cám 30%",
      detail: expect.stringMatching(/^07:30 · 225\.000.₫ \(18\.000/),
    });
    expect(line("water", { ph: 6.1, alkalinity: 90 }).title).toBe(
      "pH 6,1 (quá thấp), Kiềm 90 mg/L",
    );
    expect(
      line("sample", { fish_count: 40, amount: 2.56, unit: "kg" }),
    ).toEqual({
      title: "Cân mẫu: 64 g một con",
      detail: "40 con nặng 2,56 kg",
    });
    expect(
      line("treatment", { item: "Thay nước", amount: 30, unit: "%" }).title,
    ).toBe("Thay nước 30%");
    expect(line("harvest", { amount: 300, unit: "kg" })).toEqual({
      title: "Bán 300 kg cá",
      detail: "chưa có giá",
    });
  });

  it("names a size the way it is spoken of", () => {
    expect(gramsText(7.96)).toBe("8 g");
    expect(gramsText(64.4)).toBe("64 g");
    expect(gramsText(1234)).toBe("1,23 kg");
  });

  const log = [
    entry("feed", "2027-01-12", { item: "Cám B", amount: 6, unit: "kg" }),
    entry("feed", "2027-01-11", {
      item: "Cám A",
      amount: 5,
      unit: "kg",
      unit_price: 20000,
    }),
    entry("loss", "2027-01-11", { fish_count: 12, note: "Do vận chuyển" }),
    entry("treatment", "2027-01-11", {
      item: "Dolomite",
      amount: 40,
      unit: "kg",
    }),
    entry("water", "2027-01-11", { ph: 7.6 }),
    entry("feed", "2027-01-11", { item: "Cám A", amount: 4.5, unit: "kg" }),
    entry("water", "2027-01-05", { ph: 7 }),
    entry("prepare", "2027-01-02", {
      item: "Vôi bột rải đáy ao",
      amount: 530,
      unit: "kg",
    }),
  ];

  it("offers what was used before, with its price", () => {
    expect(itemsUsed(log, "feed")).toEqual(["Cám B", "Cám A"]);
    expect(lastOf(log, "feed", "Cám A")?.unit_price).toBe(20000);
    expect(byDay(log).map(({ entries }) => entries.length)).toEqual([
      1, 5, 1, 1,
    ]);
  });

  it("fills in the paper logbook, the oldest day first", () => {
    const book = logbookOf(log, { stocked_on: "2027-01-10" });
    expect(book.preparation).toEqual([
      {
        day: "02/01/2027",
        what: "Vôi bột rải đáy ao",
        amount: "530 kg",
        note: "",
      },
      { day: "05/01/2027", what: "pH 7", amount: "", note: "" },
    ]);
    expect(book.days[0]).toEqual({
      day: "11/01/2027",
      nth: 2,
      feeds: "Cám A",
      kg: "9,5 kg",
      medicine: "",
      water: "Dolomite 40 kg; pH 7,6",
      note: "Cá chết 12 con; Do vận chuyển",
    });
    expect(book.days).toHaveLength(2);
  });
});

describe("an axis for readings", () => {
  it("has round steps with decimals and does not start at zero", () => {
    expect(rangeScale(6.1, 8.7)).toEqual({
      min: 6,
      max: 9,
      ticks: [6, 7, 8, 9],
    });
    expect(rangeScale(0.05, 0.31).ticks[1]).toBeCloseTo(0.1);
    expect(rangeScale(5, 5).max).toBeGreaterThan(5);
  });
});
