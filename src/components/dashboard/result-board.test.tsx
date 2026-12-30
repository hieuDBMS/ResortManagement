import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ResultBoard } from "@/components/dashboard/result-board";
import type { DayTotal } from "@/lib/finance/day-book";
import { monthsEndingAt, monthPeriod } from "@/lib/finance/period";

const getExpenses = vi.fn();
const getBalances = vi.fn();
const loadFinanceOverview = vi.fn();
const getSheet = vi.fn();
const payGlance = vi.fn();
const user = vi.hoisted(() => ({ role: "manager", isManager: true }));
vi.mock("next/cache", () => ({ prefetch: async () => {} }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: () => {} }),
}));
vi.mock("@/lib/auth", () => ({ getCurrentUser: async () => user }));
vi.mock("@/lib/finance/overview", () => ({
  loadFinanceOverview: (...args: unknown[]) => loadFinanceOverview(...args),
}));
vi.mock("@/lib/attendance/data", () => ({
  getSheet: (...args: unknown[]) => getSheet(...args),
}));
vi.mock("@/lib/attendance/pay-glance", () => ({
  monthsToShow: (shown: unknown) => ({ shown, earlier: null }),
  payGlance: (...args: unknown[]) => payGlance(...args),
}));
vi.mock("@/lib/finance/data", () => ({
  getToday: async () => "2026-12-29",
  getBalances: () => getBalances(),
  getExpenses: (...args: unknown[]) => getExpenses(...args),
}));

const entry = (more: object) => ({
  id: "hens",
  kind: "expense",
  entry_date: "2026-12-08",
  description: "Chi phí gà",
  category: "Trồng trọt & chăn nuôi",
  department: "Nuôi gà",
  account: "Quỹ tiền mặt",
  amount: 700_000,
  ...more,
});
const HENS = entry({});
const GARDEN = entry({
  id: "garden",
  entry_date: "2026-12-28",
  department: "Vườn",
  description: "Tiền công",
  amount: 300_000,
});
const DINNER = entry({
  id: "dinner",
  entry_date: "2026-12-28",
  kind: "income",
  category: "Nhà hàng",
  department: null,
  amount: 5_000_000,
});
const NOVEMBER = entry({
  id: "ponds",
  entry_date: "2026-11-10",
  department: "Ao tôm",
  description: "Thức ăn tôm",
  amount: 2_000_000,
});
const months = monthsEndingAt(monthPeriod("2026-12"), 6);
let fish: DayTotal[] | null;
const withEntries = (...entries: ReturnType<typeof entry>[]) =>
  loadFinanceOverview.mockResolvedValue({
    data: {
      entries,
      fish,
      since: months[0].from,
      months,
      average: { income: 1_500_000, expense: 200_000 },
    },
    error: null,
  });
const plain = (element: Element | null) =>
  element!.textContent!.replace(/\s/g, " ");
const text = () => plain(document.body);
const show = async () => render(await ResultBoard());
const list = () =>
  screen.getByRole("list", { name: "Thu, chi, lãi lỗ từng bộ phận" });
/** The name and what is left of every department, as a wide screen says them. */
const names = () =>
  within(list())
    .getAllByRole("group")
    .map((row) => row.querySelector("summary .truncate")!.textContent);
const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  Object.assign(user, { role: "manager", isManager: true });
  getSheet.mockReset().mockResolvedValue({ data: null, error: "Chưa có." });
  payGlance.mockReset();
  getBalances
    .mockReset()
    .mockResolvedValue({ data: [{ balance: 9_000 }, { balance: 1_000 }] });
  loadFinanceOverview.mockReset();
  fish = [];
  withEntries(HENS, GARDEN, DINNER, NOVEMBER);
  getExpenses
    .mockReset()
    .mockImplementation(async (_: string, month: string) => ({
      data:
        month === "2026-12"
          ? [
              {
                id: "hens",
                items: [
                  {
                    name: "Cám viên",
                    quantity: 2,
                    unit: "bao",
                    unit_price: 350_000,
                  },
                ],
              },
            ]
          : [],
      error: null,
    }));
});

describe("the result of the resort and its departments (FR-D16)", () => {
  it("opens with this month: income, expenses, what is left, and the funds", async () => {
    await show();
    const card = screen.getByRole("region", { name: "Thu chi Tháng 12/2026" });
    expect(plain(card)).toMatch(/Thu5\.000\.000 ₫.*Chi1\.000\.000 ₫/);
    expect(plain(card)).toContain("Lãi4.000.000 ₫");
    expect(plain(card)).toContain("So với cùng kỳ tháng 11/2026");
    expect(plain(card)).toContain("Số dư các quỹ10.000 ₫");
    expect(within(card).getByRole("link", { name: "Báo cáo" })).toHaveAttribute(
      "href",
      "/finance/reports?month=2026-12",
    );
  });

  it("has income, expenses and profit or loss of every department", async () => {
    await show();
    expect(names()).toEqual(["Nhà hàng", "Vườn", "Nuôi gà"]);
    const [restaurant, garden] = within(list()).getAllByRole("group");
    expect(plain(restaurant)).toContain("Thu 5.000.000 ₫Chi –");
    expect(plain(restaurant)).toContain("Lãi5.000.000 ₫");
    expect(plain(garden)).toContain("Thu –Chi 300.000 ₫");
    expect(plain(garden)).toContain("Lỗ300.000 ₫");
    expect(text()).toContain("Chưa có thu chi: Ao tôm.");
  });

  it("follows the period that is chosen, resort and departments together", async () => {
    await show();
    press(/^Tháng 11\/2026: thu 0/);
    expect(
      screen.getByRole("region", { name: "Thu chi Tháng 11/2026" }),
    ).toHaveTextContent(/Lỗ2\.000\.000/);
    expect(names()).toEqual(["Ao tôm"]);

    press("Tuần");
    expect(names()).toEqual(["Nhà hàng", "Vườn"]);
    expect(
      screen.getByRole("button", { name: /^Tuần 28\/12/ }),
    ).toHaveAttribute("aria-pressed", "true");

    // Nothing is written down today: the day before.
    press("Ngày");
    const day = screen.getByRole("region", { name: "Thu chi Hôm qua, 28/12" });
    expect(plain(day)).toContain("Thường ngày 1,5 tr");
    expect(plain(day)).toContain("2 khoản thu, chi");
    press(/^Hôm nay, 29\/12/);
    expect(text()).toContain("Chưa ghi khoản nào");
    expect(text()).toContain("Hôm nay, 29/12 chưa có khoản thu chi nào.");
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("opens a department to its days, what was bought and its records", async () => {
    await show();
    const bought = within(list()).getByText(/^Cám viên, 2 bao/);
    expect(bought).not.toBeVisible();
    const hens = within(list()).getAllByRole("group")[2];
    fireEvent.click(hens.querySelector("summary")!);
    expect(bought).toBeVisible();
    expect(
      within(hens)
        .getAllByRole("link")
        .map((link) => decodeURIComponent(link.getAttribute("href")!)),
    ).toEqual([
      "/finance/expenses?month=2026-12&department=Nuôi gà",
      "/finance/reports?month=2026-12&view=ngay&day=2026-12-08",
    ]);
    const restaurant = within(list()).getAllByRole("group")[0];
    expect(restaurant.querySelector("a")!.getAttribute("href")).toBe(
      `/finance/incomes?month=2026-12&source=${encodeURIComponent("Nhà hàng")}`,
    );
  });

  it("is not there for a role without finance", async () => {
    user.role = "housekeeping";
    await show();
    expect(text()).toBe("");
    expect(loadFinanceOverview).not.toHaveBeenCalled();
  });

  it("says when it could not be read, and does without the items and the funds", async () => {
    loadFinanceOverview.mockResolvedValue({ data: null, error: "Đứt mạng." });
    const { unmount } = await show();
    expect(text()).toContain("Đứt mạng.");
    unmount();
    withEntries(HENS);
    getExpenses.mockResolvedValue({ data: null, error: "Đứt mạng." });
    getBalances.mockResolvedValue({ data: null, error: "Đứt mạng." });
    await show();
    expect(text()).toContain("Chi phí gà: 700.000 ₫");
    expect(text()).not.toContain("Số dư các quỹ");
  });
});

describe("the fish, which have a book of their own (FR-F29)", () => {
  const line = () => screen.queryByRole("link", { name: /^Thu chi cá/ });
  const day = (date: string, income: number, expense: number) => ({
    date,
    income,
    expense,
    net: income - expense,
    count: 1,
  });

  it("stand under the departments, follow the period and are in no total", async () => {
    fish = [day("2026-12-24", 90_000_000, 0), day("2026-12-28", 0, 4_000_000)];
    withEntries(HENS, GARDEN, DINNER, NOVEMBER);
    await show();
    expect(plain(line())).toMatch(
      /Lãi86\.000\.000 ₫.*không cộng vào khu nghỉThu 90\.000\.000 ₫Chi 4\.000\.000 ₫/,
    );
    expect(line()).toHaveAttribute("href", "/fish/money?month=2026-12");
    expect(names()).toEqual(["Nhà hàng", "Vườn", "Nuôi gà"]);
    expect(
      plain(screen.getByRole("region", { name: "Thu chi Tháng 12/2026" })),
    ).toContain("Lãi4.000.000 ₫");

    press("Tuần");
    expect(plain(line())).toContain("Lỗ4.000.000 ₫");
    press("Tháng");
    press(/^Tháng 11\/2026/);
    expect(line()).toBeNull();
  });

  it("say so when they could not be read, instead of a zero", async () => {
    fish = null;
    withEntries(HENS);
    await show();
    expect(plain(line())).toContain("Chưa đọc được");
    expect(plain(line())).not.toContain("0 ₫");
  });
});

describe("the month after the pay (FR-D15)", () => {
  const afterPay = () =>
    screen.queryByRole("region", { name: /sau khi trừ lương$/ });
  const paid = (total: number | null) => {
    getSheet.mockImplementation(async (month: string) => ({
      data: { month },
      error: null,
    }));
    payGlance.mockImplementation(({ month }: { month: string }) => ({
      month,
      href: `/attendance/payroll?month=${month}`,
      total: total === null ? null : month === "2026-12" ? total : 1_000_000,
      status: { label: month === "2026-12" ? "Tạm tính" : "Đã chốt" },
    }));
  };

  it("takes off the pay that no expense holds, each month its own", async () => {
    paid(9_000_000);
    await show();
    expect(plain(afterPay())).toMatch(
      /Lãi4\.000\.000 ₫Lương \(tạm tính\)9\.000\.000 ₫Sau khi trừ lươngLỗ5\.000\.000 ₫/,
    );
    press(/^Tháng 11\/2026/);
    expect(plain(afterPay())).toMatch(
      /Lỗ2\.000\.000 ₫Lương \(đã chốt\)1\.000\.000 ₫Sau khi trừ lươngLỗ3\.000\.000 ₫/,
    );
  });

  it("takes a month's pay off no day and no week", async () => {
    paid(9_000_000);
    await show();
    press("Tuần");
    expect(afterPay()).toBeNull();
    expect(text()).toContain("Chưa trừ lương nhân viên.");
  });

  it("does not take it off twice once it is written down", async () => {
    paid(9_000_000);
    withEntries(DINNER, entry({ category: "Lương & bảo hiểm" }));
    await show();
    expect(afterPay()).toBeNull();
    expect(text()).toContain("Đã gồm lương ghi trong khoản chi.");
  });

  it("says that the pay is missing while it is not known", async () => {
    paid(null);
    await show();
    expect(afterPay()).toBeNull();
    expect(text()).toContain("Chưa trừ lương nhân viên.");
  });

  it("tells a receptionist nothing about the pay", async () => {
    Object.assign(user, { role: "receptionist", isManager: false });
    paid(9_000_000);
    await show();
    expect(getSheet).not.toHaveBeenCalled();
    expect(afterPay()).toBeNull();
    expect(text()).toContain("Chưa trừ lương nhân viên.");
  });
});
