import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { OwedMonths } from "@/components/dashboard/owed-months";
import { owedByMonth } from "@/lib/finance/boss";

const settleMonth = vi.fn();
vi.mock("@/app/(manager)/finance/actions", () => ({
  settleMonth: (...args: unknown[]) => settleMonth(...args),
}));

const months = owedByMonth(
  (
    [
      ["2026-11-20", "Vườn", 50_000, "garden"],
      ["2026-12-08", "Nuôi gà", 700_000, "poultry"],
      ["2026-12-09", "Nuôi vịt", 300_000, "poultry"],
      ["2026-12-09", "Vườn", 90_000, "garden"],
    ] as const
  ).map(([entry_date, department, amount, book]) => ({
    entry_date,
    department,
    amount,
    book,
  })),
);
const show = (canSettle = true) =>
  render(
    <OwedMonths months={months} thisMonth="2026-12" canSettle={canSettle} />,
  );
const box = (name: string) => screen.getByRole("region", { name });
const DECEMBER = "Chờ sếp trả Gà vịt, tháng 12/2026";

beforeEach(() => settleMonth.mockReset().mockResolvedValue({ ok: true }));

describe("what the boss pays back (FR-F30)", () => {
  it("says how much for every area, one box for each month", () => {
    show();
    expect(
      screen
        .getAllByRole("region")
        .map((one) => one.getAttribute("aria-label")),
    ).toEqual([
      "Chờ sếp trả Trồng trọt, tháng 12/2026",
      DECEMBER,
      "Chờ sếp trả Trồng trọt, tháng 11/2026",
    ]);
    expect(box(DECEMBER).textContent!.replace(/\s/g, " ")).toMatch(
      /2 khoản1\.000\.000 ₫Nuôi gà700\.000 ₫Nuôi vịt300\.000 ₫/,
    );
  });

  it("opens the expenses in the book of the area, by department where it has several", () => {
    show(false);
    const hrefs = screen
      .getAllByRole("link")
      .map((link) => decodeURIComponent(link.getAttribute("href")!));
    expect(hrefs).toEqual([
      "/garden/expenses?month=2026-12",
      "/poultry/expenses?month=2026-12&department=Nuôi gà",
      "/poultry/expenses?month=2026-12&department=Nuôi vịt",
      "/garden/expenses?month=2026-11",
    ]);
  });

  it("marks a month as paid back, after asking", async () => {
    show();
    fireEvent.click(
      within(box(DECEMBER)).getByRole("button", { name: "Sếp đã trả" }),
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent!.replace(/\s/g, " ")).toContain(
      "Sếp đã trả 1.000.000 ₫ cho gà vịt?",
    );
    expect(dialog).toHaveTextContent("2 khoản của tháng 12/2026");
    expect(dialog).toHaveTextContent("Tháng này chưa hết");
    expect(settleMonth).not.toHaveBeenCalled();

    settleMonth.mockResolvedValueOnce({ message: "Số tiền vừa đổi." });
    const confirm = async () =>
      fireEvent.click(await screen.findByRole("button", { name: "Đã trả đủ" }));
    await confirm();
    expect(await screen.findByText("Số tiền vừa đổi.")).toBeVisible();
    await confirm();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(settleMonth).toHaveBeenLastCalledWith(
      "poultry",
      "2026-12",
      1_000_000,
    );
  });

  it("shows a director the amounts without the button", () => {
    show(false);
    expect(box(DECEMBER)).toHaveTextContent("1.000.000");
    expect(screen.queryByRole("button")).toBeNull();
  });
});
