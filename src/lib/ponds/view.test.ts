import { describe, expect, it } from "vitest";

import { growthLines, readingLines } from "@/lib/ponds/lines";
import { offersFor, stepOf } from "@/lib/ponds/steps";
import { farmViews } from "@/lib/ponds/view";
import { cropBoard, POND, reading } from "@/test/pond-fixtures";

describe("lines of the charts", () => {
  const water = [
    reading("2027-03-01", "08:00:00", { ph: 7.4, iron: 0.3 }),
    reading("2027-03-01", "16:10:00", { ph: 8.1 }),
    reading("2027-03-03", "08:05:00", { ph: 7.6 }),
    reading("2027-03-03", null, { iron: 0.2 }),
  ];

  it("draws morning and afternoon apart where they differ (FR-N05)", () => {
    const lines = readingLines(water, "ph", "2027-03-04")!;
    expect(lines).toMatchObject({ from: "2027-03-01", days: 4 });
    expect(lines.lines).toEqual([
      { name: "Sáng", points: [7.4, null, 7.6, null] },
      { name: "Chiều", points: [8.1, null, null, null], dashed: true },
    ]);
    expect(readingLines(water, "iron", "2027-03-04")!.lines).toEqual([
      { name: "Sắt", points: [0.3, null, 0.2, null] },
    ]);
  });

  it("draws nothing from one day, or from what is long ago", () => {
    expect(readingLines(water.slice(0, 2), "ph", "2027-03-04")).toBeNull();
    expect(readingLines(water, "oxygen", "2027-03-04")).toBeNull();
    expect(readingLines(water, "ph", "2027-08-01")).toBeNull();
  });

  it("goes from the young fish to the day they are large enough (FR-N07)", () => {
    const board = cropBoard({
      samples: [{ day: "2027-01-25", fish: 50, kg: 1 }],
    });
    const { from, days, lines } = growthLines(board, "2027-01-28")!;
    expect([from, days]).toEqual(["2027-01-10", 19]);
    const [weighed, guess] = lines;
    expect(weighed.points.filter((point) => point !== null)).toEqual([8, 20]);
    expect(guess.points[15]).toBeCloseTo(20, 5);
    expect(guess.points[18]).toBeGreaterThan(20);
    expect(
      growthLines(cropBoard({ crop: { stocked_grams: null } }), "2027-02-01"),
    ).toBeNull();
  });
});

describe("jobs with one tap (FR-N04)", () => {
  const now = { isFirst: false, feedKg: 30 };

  it("offers them with the amounts of this pond", () => {
    expect(offersFor("treatment", POND, now)[0]).toEqual({
      step: "lime-water",
      item: "Vôi nông nghiệp (CaCO₃)",
      unit: "kg",
      amount: 68,
    });
    // Four grams for each kilo of feed.
    expect(offersFor("medicine", POND, now)[0].amount).toBe(120);
    expect(
      offersFor("medicine", POND, { ...now, feedKg: null })[0].amount,
    ).toBeUndefined();
    expect(offersFor("prepare", POND, now)).toHaveLength(7);
    expect(offersFor("feed", POND, now)).toEqual([]);
  });

  it("knows a job by the name that somebody typed", () => {
    const step = (item: string) => stepOf("treatment", item, undefined);
    expect(step("Tạt vôi nông nghiệp")).toBe("lime-water");
    expect(step("Rải vôi quanh bờ")).toBe("lime-bank");
    expect(step("Thay nước tầng mặt")).toBe("change-water");
    expect(step("Yucca")).toBeUndefined();
    expect(stepOf("medicine", "Vitamin C 10%", undefined)).toBe("vitamin-c");
    expect(stepOf("prepare", "Tháo cạn ao", "drain")).toBe("drain");
    expect(stepOf("prepare", " ", "drain")).toBeUndefined();
  });
});

describe("the list of ponds", () => {
  it("shows the crop that runs in each, and the ended ones apart", () => {
    const other = { ...POND, id: "b", name: "Ao 2" };
    const crop = (id: string, started_on: string, ended_on: string | null) =>
      cropBoard({ crop: { id, started_on, ended_on, stocked_on: started_on } });
    const { ponds, past } = farmViews(
      {
        ponds: [POND, other],
        crops: [
          crop("now", "2027-01-05", null),
          crop("older", "2025-06-01", "2025-12-20"),
          crop("last", "2026-02-01", "2026-09-10"),
        ],
      },
      { today: "2027-02-01", hour: 9, lots: [] },
    );
    expect(ponds.map(({ crop }) => crop?.board.crop.id)).toEqual([
      "now",
      undefined,
    ]);
    expect(past.map(({ board }) => board.crop.id)).toEqual(["last", "older"]);
    expect(past[0].tasks).toEqual([]);
  });
});
