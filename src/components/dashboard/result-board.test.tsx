import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ResultBoard } from "@/components/dashboard/result-board";
import type { FinanceBook } from "@/lib/finance/books";
import { monthsEndingAt, monthPeriod } from "@/lib/finance/period";

const getBought = vi.fn();
const getBalances = vi.fn();
const getOwed = vi.fn();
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
  getBought: (...args: unknown[]) => getBought(...args),
  getOwed: () => getOwed(),
  getDepartments: async () => ({
    data: [
      { id: "1", name: "Nhà hàng", book: "resort" },
      { id: "2", name: "Ao tôm", book: "fish" },
      { id: "3", name: "Vườn", book: "garden" },
      { id: "4", name: "Nuôi gà", book: "poultry" },
    ],
    error: null,
  }),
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
const DUCKS = entry({
  id: "ducks",
  entry_date: "2026-12-28",
  department: "Nuôi vịt",
  description: "Lưới",
  amount: 100_000,
});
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
const MARKET = entry({
  id: "market",
  entry_date: "2026-12-28",
  department: "Nhà hàng",
  description: "Đi chợ",
  amount: 1_000_000,
});
const NOVEMBER = entry({
  id: "ponds",
  entry_date: "2026-11-10",
  department: "Ao tôm",
  description: "Thức ăn tôm",
  amount: 2_000_000,
});
const months = monthsEndingAt(monthPeriod("2026-12"), 6);
type Entries = Partial<Record<FinanceBook, ReturnType<typeof entry>[]>>;
const ALL: Entries = {
  resort: [DINNER, MARKET],
  fish: [NOVEMBER],
  garden: [GARDEN],
  poultry: [HENS, DUCKS],
};
const withEntries = (entries: Entries) =>
  loadFinanceOverview.mockResolvedValue({
    data: {
      entries: {
        resort: [],
        fish: [],
        garden: [],
        field: [],
        poultry: [],
        ...entries,
      },
      since: months[0].from,
      months,
    },
    error: null,
  });
const plain = (element: Element | null) =>
  element!.textContent!.replace(/\s/g, " ");
const text = () => plain(document.body);
const show = async () => render(await ResultBoard());
const tile = (name: string) =>
  within(screen.getByRole("group", { name: "Chọn khu vực" })).getByRole(
    "button",
    { name: new RegExp(`^${name}: `) },
  );
const said = (name: string) =>
  tile(name).getAttribute("aria-label")!.replace(/\s/g, " ");
const card = (name: string) => screen.getByRole("region", { name });
const list = () =>
  screen.getByRole("list", { name: "Thu, chi, lãi lỗ từng bộ phận" });
/** The name of every department, as a wide screen says them. */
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
  getOwed.mockReset().mockResolvedValue({
    data: [
      { book: "garden", amount: 300_000 },
      { book: "poultry", amount: 700_000 },
      { book: "poultry", amount: 100_000 },
    ],
    error: null,
  });
  loadFinanceOverview.mockReset();
  withEntries(ALL);
  getBought.mockReset().mockResolvedValue({
    data: {
      hens: [
        { name: "Cám viên", quantity: 2, unit: "bao", unit_price: 350_000 },
      ],
    },
    error: null,
  });
});

describe("every area by itself (FR-D16, FR-F29)", () => {
  it("says income, expenses and profit or loss of each, and no sum of them", async () => {
    await show();
    expect(said("Nhà hàng")).toBe(
      "Nhà hàng: thu 5.000.000 ₫, chi 1.000.000 ₫, lãi 4.000.000 ₫",
    );
    expect(said("Tôm, cá")).toBe("Tôm, cá: chưa ghi khoản nào");
    expect(said("Vườn")).toBe("Vườn: thu 0 ₫, chi 300.000 ₫, lỗ 300.000 ₫");
    expect(said("Gà vịt")).toBe("Gà vịt: thu 0 ₫, chi 800.000 ₫, lỗ 800.000 ₫");
    // 5.000.000 less everything that was spent anywhere.
    expect(text()).not.toMatch(/2\.100\.000|2\.900\.000/);
  });

  it("opens with the restaurant this month, and what lies in its funds", async () => {
    await show();
    expect(tile("Nhà hàng")).toHaveAttribute("aria-pressed", "true");
    const resort = card("Thu chi nhà hàng, Tháng 12/2026");
    expect(plain(resort)).toMatch(/Thu5\.000\.000 ₫.*Chi1\.000\.000 ₫/);
    expect(plain(resort)).toContain("Lãi4.000.000 ₫");
    expect(plain(resort)).toContain("Số dư các quỹ10.000 ₫");
    expect(
      within(resort).getByRole("link", { name: "Báo cáo" }),
    ).toHaveAttribute("href", "/finance/reports?month=2026-12");
    expect(names()).toEqual(["Nhà hàng"]);
  });

  it("shows the area that is tapped: its figures, departments, records and debt", async () => {
    await show();
    fireEvent.click(tile("Gà vịt"));
    const birds = card("Thu chi gà vịt, Tháng 12/2026");
    expect(plain(birds)).toContain("Lỗ800.000 ₫");
    expect(plain(birds)).toContain("Chờ sếp trả800.000 ₫");
    expect(plain(birds)).not.toContain("quỹ");
    expect(names()).toEqual(["Nuôi vịt", "Nuôi gà"]);

    const bought = within(list()).getByText(/^Cám viên, 2 bao/);
    expect(bought).not.toBeVisible();
    const hens = within(list()).getAllByRole("group")[1];
    fireEvent.click(hens.querySelector("summary")!);
    expect(bought).toBeVisible();
    expect(
      within(hens)
        .getAllByRole("link")
        .map((link) => decodeURIComponent(link.getAttribute("href")!)),
    ).toEqual([
      "/poultry/expenses?month=2026-12&department=Nuôi gà",
      "/poultry?month=2026-12&view=ngay&day=2026-12-08",
    ]);
  });

  it("shows the days at once where an area is not divided", async () => {
    await show();
    fireEvent.click(tile("Vườn"));
    expect(screen.queryByRole("list", { name: /từng bộ phận/ })).toBeNull();
    expect(text()).toContain("Chi tiết vườn");
    expect(text()).toContain("1 ngày có thu, chi");
    expect(screen.getByText("Tiền công: 300.000 ₫")).toBeVisible();
    expect(screen.getByRole("link", { name: "Khoản chi" })).toHaveAttribute(
      "href",
      "/garden/expenses?month=2026-12",
    );
  });

  it("has one period for all areas", async () => {
    await show();
    fireEvent.click(tile("Tôm, cá"));
    press(/^Tháng 11\/2026: thu 0/);
    expect(plain(card("Thu chi tôm, cá, Tháng 11/2026"))).toContain(
      "Lỗ2.000.000 ₫",
    );
    expect(said("Nhà hàng")).toBe("Nhà hàng: chưa ghi khoản nào");

    press("Tuần");
    expect(said("Tôm, cá")).toBe("Tôm, cá: chưa ghi khoản nào");
    expect(said("Gà vịt")).toContain("chi 100.000 ₫");

    // Nobody has written anything down today: the day before.
    press("Ngày");
    fireEvent.click(tile("Nhà hàng"));
    const day = card("Thu chi nhà hàng, Hôm qua, 28/12");
    expect(plain(day)).toContain("Thường ngày 166,7 k");
    expect(plain(day)).toContain("2 khoản thu, chi");
    press(/^Hôm nay, 29\/12/);
    expect(text()).toContain("Hôm nay, 29/12 chưa có khoản thu chi nào.");
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("is not there for a role without finance", async () => {
    user.role = "housekeeping";
    await show();
    expect(text()).toBe("");
    expect(loadFinanceOverview).not.toHaveBeenCalled();
  });

  it("says when it could not be read, and does without the items, funds and debts", async () => {
    loadFinanceOverview.mockResolvedValue({ data: null, error: "Đứt mạng." });
    const { unmount } = await show();
    expect(text()).toContain("Đứt mạng.");
    unmount();
    withEntries(ALL);
    for (const read of [getBought, getBalances, getOwed]) {
      read.mockResolvedValue({ data: null, error: "Đứt mạng." });
    }
    await show();
    expect(text()).not.toContain("Số dư các quỹ");
    fireEvent.click(tile("Gà vịt"));
    expect(text()).toContain("Chi phí gà: 700.000 ₫");
    expect(text()).not.toContain("Chờ sếp trả");
  });
});

describe("the month after the pay (FR-D15)", () => {
  const afterPay = () =>
    screen.queryByRole("region", { name: /sau khi trừ lương$/ });
  const paid = (
    total: number | null,
    ponds: number | null = null,
    hens: number | null = null,
  ) => {
    getSheet.mockImplementation(async (month: string) => ({
      data: { month },
      error: null,
    }));
    payGlance.mockImplementation(({ month }: { month: string }) => ({
      month,
      href: `/attendance/payroll?month=${month}`,
      departments: [
        {
          name: "Nhà hàng",
          total: total !== null && month === "2026-11" ? 1_000_000 : total,
        },
        { name: "Ao tôm", total: ponds },
        { name: "Nuôi gà", total: hens },
      ],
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
    fireEvent.click(tile("Tôm, cá"));
    expect(afterPay()).toBeNull();
    expect(text()).toContain("Chưa trừ lương nhân viên.");
  });

  it("takes the pay of each area off that area only (FR-F29)", async () => {
    paid(9_000_000, 3_000_000);
    await show();
    fireEvent.click(tile("Tôm, cá"));
    press(/^Tháng 11\/2026/);
    expect(plain(afterPay())).toMatch(
      /Lỗ2\.000\.000 ₫Lương \(đã chốt\)3\.000\.000 ₫Sau khi trừ lươngLỗ5\.000\.000 ₫/,
    );
    // Nobody is on the timesheet for the hens and the ducks.
    press(/^Tháng 12\/2026/);
    fireEvent.click(tile("Gà vịt"));
    expect(text()).not.toMatch(/lương/i);
  });

  it("follows as soon as somebody works in an area that had nobody", async () => {
    paid(9_000_000, null, 200_000);
    await show();
    fireEvent.click(tile("Gà vịt"));
    expect(plain(afterPay())).toMatch(
      /Lỗ800\.000 ₫Lương \(tạm tính\)200\.000 ₫Sau khi trừ lươngLỗ1\.000\.000 ₫/,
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
    withEntries({ resort: [DINNER, entry({ category: "Lương & bảo hiểm" })] });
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
