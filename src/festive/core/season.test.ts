import { afterEach, describe, expect, it, vi } from "vitest";

import {
  CHOICE_KEY,
  activeThemeId,
  festiveScript,
  vietnamDay,
} from "@/festive/core/season";

const THEMES = [
  { id: "christmas", seasons: [{ from: "12-01", to: "12-26" }] },
  { id: "new-year", seasons: [{ from: "12-25", to: "01-03" }] },
  { id: "tet", seasons: [{ from: "2027-01-30", to: "2027-02-12" }] },
];

/** What the script in <head> decides, at noon in Vietnam. */
function byScript(choice: string | null, day: string): string | null {
  vi.setSystemTime(`${day}T05:00:00Z`);
  localStorage.clear();
  if (choice !== null) localStorage.setItem(CHOICE_KEY, choice);
  document.documentElement.removeAttribute("data-festive");
  new Function(festiveScript(THEMES))();
  return document.documentElement.getAttribute("data-festive");
}

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
  document.documentElement.removeAttribute("data-festive");
});

describe("the theme of a day (FR-M07)", () => {
  it.each([
    ["auto", "2026-11-30", null],
    ["auto", "2026-12-01", "christmas"],
    ["auto", "2026-12-26", "christmas"],
    ["auto", "2026-12-27", "new-year"],
    ["auto", "2027-01-03", "new-year"],
    ["auto", "2027-01-04", null],
    ["auto", "2027-02-06", "tet"],
    ["auto", "2028-02-06", null],
    ["off", "2026-12-24", null],
    ["christmas", "2026-07-01", "christmas"],
    ["tet", "2026-12-24", "tet"],
    ["a-theme-that-was-removed", "2026-12-24", "christmas"],
  ])("%s on %s is %s, before and after the page starts", (choice, day, id) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    expect(activeThemeId(THEMES, choice, day)).toBe(id);
    expect(byScript(choice, day)).toBe(id);
  });

  it("follows the calendar when nothing was picked", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    expect(byScript(null, "2026-12-24")).toBe("christmas");
  });

  it("changes the day at midnight in Vietnam", () => {
    expect(vietnamDay(Date.parse("2026-11-30T16:59:59Z"))).toBe("2026-11-30");
    expect(vietnamDay(Date.parse("2026-11-30T17:00:00Z"))).toBe("2026-12-01");
  });
});
