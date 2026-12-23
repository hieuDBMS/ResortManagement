import { describe, expect, it } from "vitest";

import {
  formatCompactVND,
  formatDate,
  formatDateTime,
  formatMillions,
  formatPercent,
  formatShortMillions,
  formatVND,
  percentChange,
} from "./format";

// Intl uses non-breaking spaces; normalise them so the expectations stay readable.
const plain = (value: string) => value.replace(/\s/g, " ");

describe("formatVND", () => {
  it("formats integer VND with dot thousands separators", () => {
    expect(plain(formatVND(1_250_000))).toBe("1.250.000 ₫");
    expect(plain(formatVND(0))).toBe("0 ₫");
  });
});

describe("formatCompactVND", () => {
  it("uses tỷ, tr and k", () => {
    expect(formatCompactVND(2_400_000_000)).toBe("2,4 tỷ");
    expect(formatCompactVND(1_250_000)).toBe("1,3 tr");
    expect(formatCompactVND(865_000_000)).toBe("865 tr");
    expect(formatCompactVND(45_000)).toBe("45 k");
    expect(formatCompactVND(500)).toBe("500");
  });

  it("keeps the sign of negative amounts", () => {
    expect(formatCompactVND(-1_500_000)).toBe("−1,5 tr");
  });
});

describe("formatPercent and percentChange", () => {
  it("formats a ratio as a percentage", () => {
    expect(formatPercent(0.734)).toBe("73,4%");
  });

  it("returns the signed change, or null without a base", () => {
    expect(percentChange(120, 100)).toBeCloseTo(0.2);
    expect(percentChange(80, 100)).toBeCloseTo(-0.2);
    expect(percentChange(10, 0)).toBeNull();
  });
});

describe("dates", () => {
  it("formats dates as dd/mm/yyyy", () => {
    expect(formatDate("2026-12-17")).toBe("17/12/2026");
    expect(formatDate("2026-01-05T10:00:00Z")).toBe("05/01/2026");
  });

  it("formats timestamps in the resort's time zone", () => {
    expect(formatDateTime("2026-12-17T01:30:00Z")).toBe("17/12/2026 08:30");
  });
});

describe("formatMillions", () => {
  it("shows millions, and never zero for something that is there", () => {
    expect(formatMillions(401_090_000)).toBe("401,1");
    expect(formatMillions(-2_500_000)).toBe("−2,5");
    expect(formatMillions(0)).toBe("–");
    expect(formatMillions(20_000)).toBe("<0,1");
  });

  it("leaves the decimal out from a billion on", () => {
    expect(formatMillions(999_900_000)).toBe("999,9");
    expect(formatMillions(1_021_388_000)).toBe("1.021");
    expect(formatMillions(-12_345_678_000)).toBe("−12.346");
  });

  it("is shorter still in the cells of a calendar", () => {
    expect(formatShortMillions(160_406_000)).toBe("160");
    expect(formatShortMillions(-103_100_000)).toBe("−103");
    expect(formatShortMillions(99_940_000)).toBe("99,9");
    expect(formatShortMillions(0)).toBe("–");
  });
});
