import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CHOICE_KEY, festiveScript } from "@/festive/core/season";
import {
  APPEARANCE_KEY,
  SIDEBAR_KEY,
  appearanceScript,
  applyAppearance,
  readAppearance,
} from "@/lib/appearance";

const root = document.documentElement;
const bars = () => document.querySelectorAll('meta[name="theme-color"]').length;

function start(choice: string | null, systemIsDark: boolean) {
  localStorage.clear();
  if (choice !== null) localStorage.setItem(APPEARANCE_KEY, choice);
  vi.stubGlobal("matchMedia", () => ({ matches: systemIsDark }));
  new Function(appearanceScript)();
}

function clean() {
  localStorage.clear();
  root.className = "";
  root.removeAttribute("data-sidebar");
  root.removeAttribute("data-festive");
  document.head.innerHTML = "";
  window.history.replaceState(null, "", "/dashboard");
}

beforeEach(clean);
afterEach(() => {
  vi.unstubAllGlobals();
  clean();
});

describe("light or dark (FR-M09)", () => {
  it.each([
    [null, true, false],
    ["light", true, false],
    ["dark", false, true],
    ["system", false, false],
    ["system", true, true],
    ["a-look-that-was-removed", true, false],
  ])("%s with a dark phone %s is dark: %s", (choice, systemIsDark, dark) => {
    start(choice, systemIsDark);
    expect(root.classList.contains("dark")).toBe(dark);
    expect(bars()).toBe(dark ? 1 : 0);
    // The running page comes to the same answer, and says it once.
    applyAppearance(readAppearance(choice), systemIsDark);
    expect(root.classList.contains("dark")).toBe(dark);
    expect(bars()).toBe(dark ? 1 : 0);
  });

  it("goes back to light with the browser's bar", () => {
    start("dark", false);
    applyAppearance("light", true);
    expect(root.classList.contains("dark")).toBe(false);
    expect(bars()).toBe(0);
  });

  it("leaves the guests' menu light", () => {
    window.history.replaceState(null, "", "/m/abc");
    start("dark", true);
    expect(root.classList.contains("dark")).toBe(false);
    applyAppearance("dark", true);
    expect(root.classList.contains("dark")).toBe(false);
  });
});

it("folds the menu before the first paint", () => {
  localStorage.setItem(SIDEBAR_KEY, "rail");
  new Function(appearanceScript)();
  expect(root).toHaveAttribute("data-sidebar", "rail");
});

it("lets the holiday script run after it in the same <script> (FR-M07)", () => {
  localStorage.setItem(APPEARANCE_KEY, "dark");
  localStorage.setItem(CHOICE_KEY, "test-theme");
  const themes = [{ id: "test-theme", seasons: [] }];
  new Function(appearanceScript + festiveScript(themes))();
  expect(root.classList.contains("dark")).toBe(true);
  expect(root).toHaveAttribute("data-festive", "test-theme");
});
