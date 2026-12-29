import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TodayCard } from "@/components/dashboard/today-card";
import type { DayTotal } from "@/lib/finance/day-book";

const day = (
  date: string,
  income: number,
  expense: number,
  count = income + expense > 0 ? 3 : 0,
): DayTotal => ({ date, income, expense, count });

const WEEK = [
  day("2026-12-16", 12_542_000, 7_204_250),
  day("2026-12-17", 9_709_000, 2_234_250),
  day("2026-12-18", 16_322_000, 3_061_000),
  day("2026-12-19", 17_953_000, 6_269_500),
  day("2026-12-20", 76_334_000, 23_298_000),
  day("2026-12-21", 4_775_000, 3_242_250),
];
const AVERAGE = { income: 13_600_000, expense: 11_900_000 };
const show = (today: DayTotal) =>
  render(<TodayCard days={[...WEEK, today]} average={AVERAGE} />);
/** Without the narrow space that Intl puts before "₫". */
const text = () => document.body.textContent!.replace(/\s/g, " ");

describe("TodayCard", () => {
  it("shows what today brought in, cost and left, beside an ordinary day", () => {
    show(day("2026-12-22", 4_487_000, 1_698_300, 9));
    expect(screen.getByRole("heading", { name: "Hôm nay" })).toBeVisible();
    expect(text()).toContain("4.487.000 ₫");
    expect(text()).toContain("1.698.300 ₫");
    expect(text()).toContain("Lãi2.788.700 ₫");
    expect(text()).toContain("Thường ngày 13,6 tr");
    expect(screen.getByRole("link", { name: "9 khoản" })).toHaveAttribute(
      "href",
      "/finance/reports?month=2026-12&view=ngay&day=2026-12-22",
    );
  });

  it("tells about yesterday until something is written down today", () => {
    show(day("2026-12-22", 0, 0));
    expect(screen.getByRole("heading")).toHaveTextContent(
      "Hôm quaHôm nay chưa ghi khoản nào",
    );
    expect(text()).toContain("4.775.000 ₫");
    expect(screen.getByRole("link", { name: "3 khoản" })).toHaveAttribute(
      "href",
      expect.stringContaining("day=2026-12-21"),
    );
  });

  it("leads from each of the last seven days to its entries", () => {
    show(day("2026-12-22", 4_487_000, 1_698_300));
    const week = screen.getByRole("list", { name: "7 ngày gần nhất" });
    const links = within(week).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href")?.slice(-10))).toEqual([
      ...WEEK.map(({ date }) => date),
      "2026-12-22",
    ]);
    expect(links[4]).toHaveAccessibleName(
      /^Chủ Nhật, 20\/12: thu 76\.334\.000/,
    );
    expect(links[6]).toHaveAccessibleName(/^Hôm nay: thu/);
  });
});
