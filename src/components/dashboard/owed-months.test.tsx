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

const months = owedByMonth([
  { entry_date: "2026-11-20", department: "Vườn", amount: 50_000 },
  { entry_date: "2026-12-08", department: "Nuôi gà", amount: 700_000 },
  { entry_date: "2026-12-09", department: "Vườn", amount: 300_000 },
]);
const of = (department: string) => ({
  entry_date: "2026-12-08",
  department,
  amount: 1_000,
});
const show = (canSettle = true) =>
  render(
    <OwedMonths months={months} thisMonth="2026-12" canSettle={canSettle} />,
  );
const box = (name: string) => screen.getByRole("region", { name });
const DECEMBER = "Chờ sếp trả tháng 12/2026";

beforeEach(() => settleMonth.mockReset().mockResolvedValue({ ok: true }));

describe("what the boss pays back (FR-F30)", () => {
  it("says how much for every department, one box a month", () => {
    show();
    expect(box(DECEMBER).textContent!.replace(/\s/g, " ")).toMatch(
      /2 khoản1\.000\.000 ₫Nuôi gà700\.000 ₫Vườn300\.000 ₫/,
    );
    expect(box("Chờ sếp trả tháng 11/2026")).toHaveTextContent("50.000");
  });

  it("opens the expenses of a department, those of the ponds in their own book", () => {
    render(
      <OwedMonths
        months={owedByMonth([
          { ...of("Vườn"), book: "resort" },
          { ...of("Ao cá"), book: "fish" },
        ])}
        thisMonth="2026-12"
        canSettle={false}
      />,
    );
    const hrefs = screen
      .getAllByRole("link")
      .map((link) => decodeURIComponent(link.getAttribute("href")!));
    expect(hrefs).toEqual([
      "/fish/money/expenses?month=2026-12",
      "/finance/expenses?month=2026-12&department=Vườn",
    ]);
  });

  it("marks a month as paid back, after asking", async () => {
    show();
    fireEvent.click(
      within(box(DECEMBER)).getByRole("button", { name: "Sếp đã trả" }),
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent!.replace(/\s/g, " ")).toContain(
      "Sếp đã trả 1.000.000 ₫ của tháng 12/2026?",
    );
    expect(dialog).toHaveTextContent("2 khoản");
    expect(dialog).toHaveTextContent("Tháng này chưa hết");
    expect(settleMonth).not.toHaveBeenCalled();

    settleMonth.mockResolvedValueOnce({ message: "Số tiền vừa đổi." });
    const confirm = async () =>
      fireEvent.click(await screen.findByRole("button", { name: "Đã trả đủ" }));
    await confirm();
    expect(await screen.findByText("Số tiền vừa đổi.")).toBeVisible();
    await confirm();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(settleMonth).toHaveBeenLastCalledWith("2026-12", 1_000_000);
  });

  it("shows a director the amounts without the button", () => {
    show(false);
    expect(box(DECEMBER)).toHaveTextContent("1.000.000");
    expect(screen.queryByRole("button")).toBeNull();
  });
});
