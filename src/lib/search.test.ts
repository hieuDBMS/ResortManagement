import { expect, it } from "vitest";

import { matchesAmount, matchesSearch } from "@/lib/search";

it("finds words in any order, without accents", () => {
  expect(matchesSearch("Nước suối 500 ml", "suoi nuoc")).toBe(true);
  expect(matchesSearch("Đèn trang trí", "den")).toBe(true);
  expect(matchesSearch("Đèn trang trí", "den vuon")).toBe(false);
});

it("finds an amount by its first digits (FR-F06)", () => {
  expect(matchesAmount(1_250_000, "1.250")).toBe(true);
  expect(matchesAmount(1_250_000, "1250000")).toBe(true);
  expect(matchesAmount(1_250_000, "250")).toBe(false);
  // One digit, or words beside it, is not an amount.
  expect(matchesAmount(500_000, "5")).toBe(false);
  expect(matchesAmount(500_000, "phòng 50")).toBe(false);
});
