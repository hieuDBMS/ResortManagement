import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  PayrollCard,
  PayrollSummary,
} from "@/components/dashboard/payroll-card";
import type { PayGlance } from "@/lib/attendance/pay-glance";
import { day, employee, id, sheetOf } from "@/test/attendance-fixtures";

const getSheet = vi.fn();
const user = vi.hoisted(() => ({ role: "manager" }));
vi.mock("next/cache", () => ({ prefetch: async () => {} }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: () => {} }),
}));
vi.mock("@/lib/auth", () => ({ getCurrentUser: async () => user }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/finance/data", () => ({ getToday: async () => "2026-12-21" }));
vi.mock("@/lib/attendance/data", () => ({
  getSheet: (...args: unknown[]) => getSheet(...args),
}));

const PAY: PayGlance = {
  month: "2026-12",
  name: "tháng 12/2026",
  href: "/attendance/payroll?month=2026-12",
  status: { label: "Tạm tính", tone: "info" },
  total: 12_000_000,
  detail: ["Đã tính 2/3 người"],
  facts: [{ label: "Ngày công", value: "40", note: "3 người" }],
  departments: [
    {
      id: "a",
      name: "Bếp",
      book: "resort",
      total: 12_000_000,
      share: 1,
      detail: ["2 người", "40 công"],
      people: [
        { id: "1", name: "Lan", detail: ["20 công"], pay: 7_000_000 },
        { id: "2", name: "Minh", detail: ["20 công"], pay: 5_000_000 },
      ],
    },
    {
      id: "b",
      name: "Vườn",
      book: "garden",
      total: null,
      share: 0,
      detail: ["1 người", "0 công"],
      people: [
        { id: "3", name: "Hoa", detail: ["Chưa có mức lương"], pay: null },
      ],
    },
  ],
};
/** Without the narrow space that Intl puts before "₫". */
const text = () => document.body.textContent!.replace(/\s/g, " ");

describe("PayrollSummary", () => {
  it("shows the total, what it stands on and the month before", () => {
    render(
      <PayrollSummary
        name="tháng 12/2026"
        pay={PAY}
        earlier={{
          ...PAY,
          name: "tháng 11/2026",
          href: "/attendance/payroll?month=2026-11",
          total: 11_000_000,
        }}
      />,
    );
    expect(text()).toContain("Lương tháng 12/2026");
    expect(text()).toContain("12.000.000 ₫");
    expect(text()).toContain("không tự ghi vào khoản chi");
    expect(screen.getByText("Tạm tính")).toBeVisible();
    expect(screen.getByRole("link", { name: "Bảng lương" })).toHaveAttribute(
      "href",
      "/attendance/payroll?month=2026-12",
    );
    expect(
      screen.getByRole("link", { name: /Tháng 11\/2026.*11\.000\.000/ }),
    ).toHaveAttribute("href", "/attendance/payroll?month=2026-11");
  });

  it("opens a department to its people and their pay", () => {
    render(<PayrollSummary name="tháng 12/2026" pay={PAY} earlier={null} />);
    const list = screen.getByRole("list", { name: "Lương theo bộ phận" });
    expect(within(list).getByText("Lan")).not.toBeVisible();
    fireEvent.click(within(list).getByText("Bếp"));
    expect(within(list).getByText("Lan")).toBeVisible();
    expect(text()).toContain("7.000.000 ₫");
  });

  it("never shows a pay that is not known as 0", () => {
    render(
      <PayrollSummary
        name="tháng 12/2026"
        pay={{ ...PAY, total: null }}
        earlier={{ ...PAY, total: null }}
      />,
    );
    expect(text()).toContain("Chưa tính được");
    expect(screen.getAllByText("Chưa tính")).toHaveLength(2);
    expect(text()).not.toMatch(/(^|\D)0 ₫/);
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });

  it("says so when no day is marked yet", () => {
    render(<PayrollSummary name="tháng 12/2026" pay={null} earlier={null} />);
    expect(text()).toContain("Lương tháng 12/2026");
    expect(text()).toContain("Chưa chấm công ngày nào");
  });
});

describe("PayrollCard", () => {
  const sheet = sheetOf({
    people: [employee(1, "Lan")],
    days: { [id(1)]: { 1: day("X"), 2: day("X") } },
  });
  beforeEach(() => {
    user.role = "manager";
    getSheet.mockReset().mockImplementation(async (month: string) => ({
      data: month === "2026-12" ? sheet : sheetOf({ month }),
      error: null,
    }));
  });
  const show = async (address: Record<string, string> = {}) =>
    render(await PayrollCard({ searchParams: Promise.resolve(address) }));

  it("reads this month and the one before", async () => {
    await show();
    expect(getSheet.mock.calls).toEqual([
      ["2026-12", "2026-12-21"],
      ["2026-11", "2026-12-21"],
    ]);
    expect(text()).toContain("Lương tháng 12/2026");
  });

  it("follows the period of the overview: the last month of one that is over", async () => {
    await show({ year: "2025" });
    expect(getSheet.mock.calls.map(([month]) => month)).toEqual([
      "2025-12",
      "2025-11",
    ]);
    // Nobody was marked then: no other month stands in for it.
    expect(text()).toContain("Lương tháng 12/2025");
    expect(text()).toContain("Chưa chấm công ngày nào");
  });

  it("does not show the month before for one that is over without any attendance", async () => {
    getSheet.mockImplementation(async (month: string) => ({
      data: month === "2026-10" ? sheet : sheetOf({ month }),
      error: null,
    }));
    await show({ month: "2026-11" });
    expect(text()).toContain("Lương tháng 11/2026");
    expect(text()).toContain("Chưa chấm công ngày nào");
  });

  it.each(["receptionist", "housekeeping"])(
    "shows and reads nothing for %s",
    async (role) => {
      user.role = role;
      const { container } = await show();
      expect(container).toBeEmptyDOMElement();
      expect(getSheet).not.toHaveBeenCalled();
    },
  );

  it("is there for the director", async () => {
    user.role = "director";
    await show();
    expect(text()).toContain("Lương tháng 12/2026");
  });

  it("says what went wrong and offers another try", async () => {
    getSheet.mockResolvedValue({ data: null, error: "Chưa đọc được dữ liệu." });
    await show();
    expect(text()).toContain("Chưa đọc được dữ liệu.");
    expect(screen.getByRole("button", { name: /Thử lại/ })).toBeVisible();
  });

  it("does without the month before when only that one cannot be read", async () => {
    getSheet.mockImplementation(async (month: string) =>
      month === "2026-12"
        ? { data: sheet, error: null }
        : { data: null, error: "Chưa đọc được dữ liệu." },
    );
    await show();
    expect(text()).not.toContain("Chưa đọc được dữ liệu.");
    expect(text()).toContain("chấm công đến 2/12");
  });
});
