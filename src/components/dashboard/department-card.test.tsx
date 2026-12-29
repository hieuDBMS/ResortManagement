import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DepartmentCard } from "@/components/dashboard/department-card";

const getExpenses = vi.fn();
const user = vi.hoisted(() => ({ role: "manager" }));
vi.mock("next/cache", () => ({ prefetch: async () => {} }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: () => {} }),
}));
vi.mock("@/lib/auth", () => ({ getCurrentUser: async () => user }));
vi.mock("@/lib/finance/data", () => ({
  getToday: async () => "2026-12-29",
  getExpenses: (...args: unknown[]) => getExpenses(...args),
}));

const expense = (more: object) => ({
  status: "paid",
  expense_date: "2026-12-08",
  description: "Chi phí gà",
  department_id: "hens",
  department: "Nuôi gà",
  amount: 700_000,
  items: [{ name: "Cám viên", quantity: 2, unit: "bao", unit_price: 350_000 }],
  ...more,
});
const text = () => document.body.textContent!.replace(/\s/g, " ");
const show = async () => render(await DepartmentCard({}));

beforeEach(() => {
  user.role = "manager";
  getExpenses.mockReset().mockResolvedValue({
    data: [
      expense({}),
      expense({
        department_id: "garden",
        department: "Vườn",
        description: "Tiền công",
        amount: 300_000,
        items: [],
      }),
    ],
    error: null,
  });
});

describe("DepartmentCard (FR-D14)", () => {
  it("opens a department to its days and what was bought", async () => {
    await show();
    expect(getExpenses).toHaveBeenCalledWith("2026-12");
    expect(text()).toContain("Tháng 12/2026");
    const list = screen.getByRole("list", { name: "Chi theo bộ phận" });
    expect(list.textContent).toMatch(/Nuôi gà.*700\.000.*Vườn.*300\.000/);
    expect(list).toHaveTextContent("70%");
    const bought = within(list).getByText(/^Cám viên, 2 bao/);
    expect(bought).not.toBeVisible();
    fireEvent.click(within(list).getByText("Nuôi gà"));
    expect(bought).toBeVisible();
    expect(screen.getByRole("link", { name: "Khoản chi" })).toHaveAttribute(
      "href",
      "/finance/expenses",
    );
  });

  it("is not there for a role without finance", async () => {
    user.role = "housekeeping";
    await show();
    expect(text()).toBe("");
    expect(getExpenses).not.toHaveBeenCalled();
  });

  it("says when nothing was spent, and when it could not be read", async () => {
    getExpenses.mockResolvedValue({ data: [], error: null });
    const { unmount } = await show();
    expect(text()).toContain("Tháng này chưa có khoản chi nào.");
    unmount();
    getExpenses.mockResolvedValue({ data: null, error: "Chưa tải được." });
    await show();
    expect(text()).toContain("Chưa tải được.");
  });
});
