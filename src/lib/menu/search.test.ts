import { describe, expect, it } from "vitest";

import { matches, searchText, searchWords } from "@/lib/menu/search";

const find = (text: string, query: string) =>
  matches(searchText(text), searchWords(query));

describe("finding a dish (FR-Q02)", () => {
  it("needs no accents and no capitals", () => {
    expect(find("Gà kho gừng", "ga")).toBe(true);
    expect(find("Gà kho gừng", "GA KHO")).toBe(true);
    expect(find("Đậu hũ chiên", "dau hu")).toBe(true);
    expect(find("Phở bò", "pho")).toBe(true);
  });

  it("matches the start of a word, not its middle", () => {
    expect(find("Morning glory with garlic, less sugar", "ga")).toBe(true);
    expect(find("Vegan fried rice with sugar", "ga")).toBe(false);
    expect(find("Boiled pork (large)", "pork lar")).toBe(true);
    expect(find("Boiled pork (large)", "pork beef")).toBe(false);
  });

  it("finds words anywhere in scripts without spaces", () => {
    expect(find("ไก่ทอดน้ำปลา", "น้ำปลา")).toBe(true);
    expect(find("红烧鸡", "鸡")).toBe(true);
  });

  it("shows everything for an empty query", () => {
    expect(searchWords("   ")).toEqual([]);
    expect(matches("anything", [])).toBe(true);
  });
});
