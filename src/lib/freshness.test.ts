import { beforeEach, expect, it } from "vitest";

import {
  forgetLoaded,
  isOld,
  noteLoading,
  noteRefreshed,
} from "@/lib/freshness";

const REPORT = "/finance/reports?month=2026-12";
const MINUTE = 60_000;

beforeEach(forgetLoaded);

it("calls a kept screen old after a minute", () => {
  noteLoading(REPORT, 0);
  expect(isOld(REPORT, MINUTE - 1)).toBe(false);
  expect(isOld(REPORT, MINUTE)).toBe(true);
});

it("knows that opening a kept screen again does not load it", () => {
  noteLoading(REPORT, 0);
  noteLoading(REPORT, 2 * MINUTE);
  expect(isOld(REPORT, 2 * MINUTE)).toBe(true);
  // After five minutes the browser has thrown its copy away and loads it.
  noteLoading(REPORT, 5 * MINUTE);
  expect(isOld(REPORT, 5 * MINUTE)).toBe(false);
});

it("takes the parts of a report for one screen, and another month for another", () => {
  noteLoading(REPORT, 0);
  expect(isOld(`${REPORT}&view=ngay&day=2026-12-02`, MINUTE)).toBe(true);
  expect(isOld("/finance/reports?month=2026-11", MINUTE)).toBe(false);
});

it("starts again when the copies are gone", () => {
  noteLoading(REPORT, 0);
  noteLoading("/dashboard", 0);
  noteRefreshed("/dashboard", MINUTE);
  expect(isOld("/dashboard", MINUTE)).toBe(false);
  expect(isOld(REPORT, MINUTE)).toBe(false);
});
