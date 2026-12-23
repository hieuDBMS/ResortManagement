import { describe, expect, it } from "vitest";

import {
  cleanName,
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
    expect(suggestedSources(["Tiền phòng"])).toEqual([
      "Bán lúa",
      "Bán cá",
      "Bán tôm",
    ]);
    expect(suggestedSources(["bán LÚA", "Bán cà"])).toEqual([
      "Bán cá",
      "Bán tôm",
    ]);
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
