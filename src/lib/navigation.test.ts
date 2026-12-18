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

  it("has no duplicate links", () => {
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("marks the most specific item as active", () => {
    expect(activeHref("/rooms", hrefs)).toBe("/rooms");
    expect(activeHref("/rooms/types", hrefs)).toBe("/rooms/types");
    expect(activeHref("/finance/expenses/new", hrefs)).toBe(
      "/finance/expenses",
    );
    expect(activeHref("/roomsx", hrefs)).toBeUndefined();
  });
});

describe("isProtectedPath", () => {
  it("matches a prefix and the pages below it, but not look-alikes", () => {
    expect(isProtectedPath("/dashboard")).toBe(true);
    expect(isProtectedPath("/inventory/stock")).toBe(true);
    expect(isProtectedPath("/login")).toBe(false);
    expect(isProtectedPath("/")).toBe(false);
    expect(isProtectedPath("/settingsx")).toBe(false);
  });
});
