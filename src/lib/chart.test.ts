import { describe, expect, it } from "vitest";

import { niceScale } from "./chart";

describe("niceScale", () => {
  it("rounds the maximum up to a clean step", () => {
    expect(niceScale(1_610_000_000)).toEqual({
      max: 2_000_000_000,
      step: 500_000_000,
      ticks: [0, 500_000_000, 1_000_000_000, 1_500_000_000, 2_000_000_000],
    });
  });

  it("covers the maximum with ticks that start at zero", () => {
    const scale = niceScale(37);
    expect(scale.ticks[0]).toBe(0);
    expect(scale.max).toBeGreaterThanOrEqual(37);
    expect(scale.ticks.at(-1)).toBe(scale.max);
  });

  it("handles an empty series", () => {
    expect(niceScale(0).max).toBe(1);
  });
});
