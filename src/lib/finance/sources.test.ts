import { describe, expect, it } from "vitest";

import {
  cleanName,
  fishSource,
  hasFixedName,
  orderOfNew,
  sameName,
  SOURCE_NAME_LENGTH,
  suggestedSources,
} from "@/lib/finance/sources";

/** Income sources that managers add themselves (FR-F24). */

describe("names of income sources", () => {
  it("keeps one form of every accent, single spaces and a length that fits", () => {
    expect(cleanName("  Bán   tôm ".normalize("NFD"))).toBe("Bán tôm");
    expect(cleanName("   ")).toBe("");
    expect(cleanName("a".repeat(200))).toHaveLength(SOURCE_NAME_LENGTH);
  });

  it("takes capitals for the same name, but not other accents", () => {
    expect(sameName("Bán Tôm", " bán tôm")).toBe(true);
    // Fish is not aubergine.
    expect(sameName("Bán cá", "Bán cà")).toBe(false);
  });

  it("lets nobody rename what the rules look up by name", () => {
    expect(
      ["Tiền phòng", "Nhà hàng", "Quầy bar", "Bán lúa", "Khác"].filter(
        hasFixedName,
      ),
    ).toEqual(["Tiền phòng", "Nhà hàng", "Quầy bar"]);
  });

  it("offers what the farm sells until it is on the list", () => {
    expect(suggestedSources("garden", ["Khác"])).toEqual(["Bán rau, trái cây"]);
    expect(suggestedSources("field", ["Khác"])).toEqual(["Bán lúa"]);
    expect(suggestedSources("field", ["bán LÚA"])).toEqual([]);
    // Each area sells its own things, the restaurant none of them (FR-F29).
    expect(suggestedSources("resort", ["Tiền phòng"])).toEqual([]);
  });

  it("finds where the fish of the ponds goes, whatever kind it is named after", () => {
    const pick = (...names: string[]) =>
      fishSource(names.map((name) => ({ name })))?.name;
    expect(pick("Nhà hàng", "Bán cá tra", "Bán lúa")).toBe("Bán cá tra");
    expect(pick("Bán cá tra", "BÁN CÁ")).toBe("BÁN CÁ");
    // The only source of the book, whatever it was renamed to.
    expect(pick("Cá rô phi")).toBe("Cá rô phi");
    // Two kinds of fish: a person picks. Bran is no fish.
    expect(pick("Bán cá tra", "Bán cá lóc")).toBeUndefined();
    expect(pick("Bán cám", "Khác")).toBeUndefined();
  });

  it("puts a new source after the others and before 'Khác'", () => {
    expect(
      orderOfNew([
        { name: "Tiền phòng", sort_order: 1 },
        { name: "Tour & hoạt động", sort_order: 5 },
        { name: "Khác", sort_order: 6 },
      ]),
    ).toBe(5);
    expect(orderOfNew([])).toBe(0);
  });
});
