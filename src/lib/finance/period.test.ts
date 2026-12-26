import { describe, expect, it } from "vitest";

import { elsewhereNote } from "@/lib/finance/period";

describe("elsewhereNote (FR-F27)", () => {
  it("says which month has a record that the list of now does not show", () => {
    expect(elsewhereNote("2026-11-17", "2026-12-26")).toBe(
      "Ngày 17/11/2026: xem ở danh sách tháng 11/2026.",
    );
    expect(elsewhereNote("2025-12-26", "2026-12-26")).toContain(
      "tháng 12/2025",
    );
    expect(elsewhereNote("2026-12-01", "2026-12-26")).toBe("");
  });
});
