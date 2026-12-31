import { describe, expect, it, vi } from "vitest";

import { MANAGER_NAV, activeHref } from "./navigation";
import { isProtectedPath } from "./supabase/proxy";

vi.mock("server-only", () => ({}));

const hrefs = MANAGER_NAV.flatMap((group) =>
  group.items.map((item) => item.href),
);

describe("manager navigation", () => {
  it("only links to routes that need sign-in", () => {
    for (const href of hrefs) {
      expect(isProtectedPath(href), href).toBe(true);
    }
  });

  it("only has screens with real data (FR-M06)", () => {
    expect(hrefs).toEqual([
      "/dashboard",
      "/finance/reports",
      "/finance/incomes",
      "/finance/expenses",
      "/finance/accounts",
      "/orders",
      "/menu",
      "/menu/places",
      "/finance/exchange",
      "/fish/ponds",
      "/fish",
      "/fish/money",
      "/garden",
      "/field",
      "/poultry",
      "/inventory/stock",
      "/inventory/documents",
      "/inventory/report",
      "/inventory/items",
      "/inventory/suppliers",
      "/purchasing",
      "/attendance",
      "/attendance/payroll",
      "/attendance/employees",
      "/staff",
    ]);
  });

  it("has a section for each side of the business, the resort as one (FR-M12)", () => {
    expect(MANAGER_NAV.map(({ title }) => title)).toEqual([
      "Tổng quan",
      "Resort",
      "Nông trại",
      "Kho & mua hàng",
      "Nhân viên",
    ]);
  });

  it("has no duplicate links", () => {
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("marks the most specific item as active", () => {
    expect(activeHref("/a/b/c", ["/a", "/a/b"])).toBe("/a/b");
    expect(activeHref("/staff", hrefs)).toBe("/staff");
    expect(activeHref("/finance/expenses/new", hrefs)).toBe(
      "/finance/expenses",
    );
    expect(activeHref("/staffx", hrefs)).toBeUndefined();
    // Incomes of the fish are not a lot that was weighed (FR-F29).
    expect(activeHref("/fish/money/incomes", hrefs)).toBe("/fish/money");
    expect(activeHref("/fish/some-lot", hrefs)).toBe("/fish");
    expect(activeHref("/garden/expenses", hrefs)).toBe("/garden");
  });
});

describe("isProtectedPath", () => {
  it("matches a prefix and the pages below it, but not look-alikes", () => {
    expect(isProtectedPath("/dashboard")).toBe(true);
    expect(isProtectedPath("/finance/incomes")).toBe(true);
    expect(isProtectedPath("/login")).toBe(false);
    expect(isProtectedPath("/")).toBe(false);
    expect(isProtectedPath("/staffx")).toBe(false);
  });
});
