import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DepartmentCard } from "@/components/dashboard/department-card";

const getExpenses = vi.fn();
const getOwed = vi.fn();
const settleMonth = vi.fn();
const loadFinanceOverview = vi.fn();
const getSheet = vi.fn();
const payGlance = vi.fn();
vi.mock("@/app/(manager)/finance/actions", () => ({
  settleMonth: (...args: unknown[]) => settleMonth(...args),
}));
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
  getExpenses: (...args: unknown[]) => getExpenses(...args),
  getOwed: () => getOwed(),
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
  department: "Vườn",
  description: "Tiền công",
  amount: 300_000,
});
const DINNER = entry({
  id: "dinner",
  kind: "income",
  category: "Nhà hàng",
  department: null,
  amount: 5_000_000,
});
const withEntries = (...month: ReturnType<typeof entry>[]) =>
  loadFinanceOverview.mockResolvedValue({
    data: {
      month,
      current: {
        net: month.reduce(
          (sum, { kind, amount }) =>
            sum + (kind === "income" ? amount : -amount),
          0,
        ),
      },
    },
    error: null,
  });
const text = () => document.body.textContent!.replace(/\s/g, " ");
const show = async () => render(await DepartmentCard({}));

beforeEach(() => {
  user.role = "manager";
  user.isManager = true;
  settleMonth.mockReset().mockResolvedValue({ ok: true });
  getOwed.mockReset().mockResolvedValue({ data: [], error: null });
  getSheet.mockReset().mockResolvedValue({ data: null, error: "Chưa có." });
  payGlance.mockReset();
  loadFinanceOverview.mockReset();
  withEntries(HENS, GARDEN, DINNER);
  getExpenses.mockReset().mockResolvedValue({
    data: [
      {
        id: "hens",
        account: "Quỹ tiền mặt",
        amount: 700_000,
        items: [
          { name: "Cám viên", quantity: 2, unit: "bao", unit_price: 350_000 },
        ],
      },
      { id: "garden", account: "Quỹ tiền mặt", amount: 300_000, items: [] },
    ],
    error: null,
  });
});

describe("DepartmentCard (FR-D14, FR-D15)", () => {
  it("shows the profit or loss, and opens to the days and what was bought", async () => {
    await show();
    expect(getExpenses).toHaveBeenCalledWith("2026-12");
    expect(text()).toContain("Tháng 12/2026");
    const list = screen.getByRole("list", { name: "Lãi lỗ theo bộ phận" });
    expect(list.textContent).toMatch(
      /Nhà hàngLãi5\.000\.000.*VườnLỗ300\.000.*Nuôi gàLỗ700\.000/,
    );
    const bought = within(list).getByText(/^Cám viên, 2 bao/);
    expect(bought).not.toBeVisible();
    fireEvent.click(within(list).getByText("Nuôi gà"));
    expect(bought).toBeVisible();
    expect(screen.getByRole("link", { name: "Báo cáo" })).toHaveAttribute(
      "href",
      "/finance/reports",
    );
  });

  it("is not there for a role without finance", async () => {
    user.role = "housekeeping";
    await show();
    expect(text()).toBe("");
    expect(getExpenses).not.toHaveBeenCalled();
  });

  it("says when nothing was written down, and when it could not be read", async () => {
    withEntries();
    const { unmount } = await show();
    expect(text()).toContain("Tháng này chưa có khoản thu chi nào.");
    expect(screen.queryByRole("region", { name: /^Lãi lỗ/ })).toBeNull();
    unmount();
    getExpenses.mockResolvedValue({ data: null, error: "Chưa tải được." });
    await show();
    expect(text()).toContain("Chưa tải được.");
  });
});

describe("the month as a whole (FR-D15)", () => {
  const month = () =>
    screen
      .getByRole("region", { name: "Lãi lỗ tháng 12/2026" })
      .textContent!.replace(/\s/g, " ");
  const paid = (total: number | null) => {
    getSheet.mockResolvedValue({ data: {}, error: null });
    payGlance.mockReturnValue({ total, status: { label: "Tạm tính" } });
  };

  it("takes off the pay that no expense holds", async () => {
    paid(9_000_000);
    await show();
    expect(month()).toMatch(
      /Lãi4\.000\.000 ₫Lương \(tạm tính\)9\.000\.000 ₫Sau khi trừ lươngLỗ5\.000\.000 ₫/,
    );
  });

  it("does not take it off twice once it is written down", async () => {
    paid(9_000_000);
    withEntries(DINNER, entry({ category: "Lương & bảo hiểm" }));
    await show();
    expect(month()).toContain("Đã gồm lương ghi trong khoản chi.");
    expect(month()).not.toContain("9.000.000");
  });

  it("says that the pay is missing while it is not known", async () => {
    paid(null);
    await show();
    expect(month()).toContain("Lãi4.000.000 ₫");
    expect(month()).toContain("Chưa trừ lương nhân viên.");
  });

  it("tells a receptionist nothing about the pay", async () => {
    Object.assign(user, { role: "receptionist", isManager: false });
    paid(9_000_000);
    await show();
    expect(getSheet).not.toHaveBeenCalled();
    expect(month()).toContain("Chưa trừ lương nhân viên.");
    expect(month()).not.toContain("9.000.000");
  });
});

describe("what the boss pays back (FR-F30)", () => {
  const owed = (entry_date: string, department: string, amount: number) => ({
    entry_date,
    department,
    amount,
  });
  const box = (name: string) => screen.queryByRole("region", { name });
  const DECEMBER = "Chờ sếp trả tháng 12/2026";

  beforeEach(() =>
    getOwed.mockResolvedValue({
      data: [
        owed("2026-11-20", "Vườn", 50_000),
        owed("2026-12-08", "Nuôi gà", 700_000),
        owed("2026-12-09", "Vườn", 300_000),
      ],
      error: null,
    }),
  );

  it("says how much for every department, one box a month", async () => {
    await show();
    expect(box(DECEMBER)!.textContent!.replace(/\s/g, " ")).toMatch(
      /1\.000\.000 ₫.*Nuôi gà700\.000 ₫Vườn300\.000 ₫/,
    );
    expect(box("Chờ sếp trả tháng 11/2026")).toHaveTextContent("50.000");
  });

  it("is not there when nothing waits", async () => {
    getOwed.mockResolvedValue({ data: [], error: null });
    await show();
    expect(text()).not.toMatch(/sếp/i);
  });

  it("marks a month as paid back, after asking", async () => {
    await show();
    const open = () =>
      fireEvent.click(
        within(box(DECEMBER)!).getByRole("button", { name: "Sếp đã trả" }),
      );
    open();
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

  it("shows a director the amounts without the button", async () => {
    Object.assign(user, { role: "director", isManager: false });
    await show();
    expect(box(DECEMBER)).toHaveTextContent("1.000.000");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("says what is paid back, and when it could not be read", async () => {
    getOwed.mockResolvedValue({ data: [], error: null });
    getExpenses.mockResolvedValue({
      data: [
        { id: "a", items: [], amount: 700_000, account: "Sếp đã trả" },
        { id: "b", items: [], amount: 700_000, account: "Quỹ tiền mặt" },
      ],
      error: null,
    });
    const { unmount } = await show();
    expect(text()).toContain("Sếp đã trả700.000 ₫ của tháng 12/2026");
    unmount();
    getOwed.mockResolvedValue({ data: null, error: "Đứt mạng." });
    await show();
    expect(text()).toContain("Đứt mạng.");
  });
});
