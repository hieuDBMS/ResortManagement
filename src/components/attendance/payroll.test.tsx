import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { HowItAddsUp } from "@/components/attendance/payroll-overview";
import { PayrollView } from "@/components/attendance/payroll-view";
import { payrollOf } from "@/lib/attendance/payroll";
import type { AttendanceSheet, PayrollRules } from "@/lib/attendance/types";
import { day, employee, id, sheetOf } from "@/test/attendance-fixtures";

const saveSalaries = vi.fn();
const saveRules = vi.fn();
vi.mock("@/app/(manager)/attendance/actions", () => ({
  saveRules: (...args: unknown[]) => saveRules(...args),
  saveSalaries: (...args: unknown[]) => saveSalaries(...args),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams("month=2026-11"),
}));

const rules: PayrollRules = {
  from_month: "2026-11-01",
  days_off: 2,
  hours_per_day: 8,
  ot_normal: 1.5,
  ot_rest_day: 2,
  ot_holiday: 3,
  unused_day_off_rate: 0,
};
const show = (more: Partial<AttendanceSheet> = {}, canEdit = true) =>
  render(
    <PayrollView
      canEdit={canEdit}
      payroll={payrollOf(
        sheetOf({
          month: "2026-11",
          people: [
            employee(1, "Lan"),
            employee(2, "Minh", { department_id: id(51), department: "Vườn" }),
          ],
          days: {
            [id(1)]: Object.fromEntries(
              Array.from({ length: 30 }, (_, i) => [i + 1, day("X", 1)]),
            ),
          },
          ...more,
        }),
      )}
    />,
  );

beforeEach(() => saveSalaries.mockReset());

it("says what is missing instead of showing a pay of 0", () => {
  show();
  expect(screen.getByText("Chưa tính được")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Đặt quy tắc" })).toBeEnabled();
  expect(screen.getByText("Đã nhập 0/2 người")).toBeInTheDocument();
});

it("saves only the salaries that were typed", async () => {
  saveSalaries.mockResolvedValue({ ok: true, message: "Đã lưu lương." });
  show();
  fireEvent.click(screen.getByRole("button", { name: "Nhập lương" }));
  fireEvent.change(screen.getByLabelText("Lương cứng của Lan"), {
    target: { value: "9000000" },
  });
  fireEvent.change(screen.getByLabelText("Ngày nghỉ mỗi tháng của Lan"), {
    target: { value: "1,5" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Lưu lương của 1 người" }),
  );
  expect(await screen.findByText("Đã lưu lương.")).toBeInTheDocument();
  expect(saveSalaries).toHaveBeenCalledWith("2026-11", [
    { employee_id: id(1), monthly_salary: 9_000_000, days_off: 1.5 },
  ]);
});

it("does not send a day off without a salary", () => {
  show();
  fireEvent.click(screen.getByRole("button", { name: "Nhập lương" }));
  fireEvent.change(screen.getByLabelText("Ngày nghỉ mỗi tháng của Lan"), {
    target: { value: "2" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Lưu lương của 1 người" }),
  );
  expect(screen.getByText("Nhập lương cứng.")).toBeInTheDocument();
  expect(saveSalaries).not.toHaveBeenCalled();
});

it("filters by department and explains the pay of a person", () => {
  const pay = { salary: 9_000_000, days_off: null, from_month: "2026-11-01" };
  show({ payroll: { rules, pay: { [id(1)]: pay, [id(2)]: pay } } });
  fireEvent.click(screen.getByRole("button", { name: /Buồng phòng/ }));
  const table = within(screen.getByRole("table"));
  expect(table.queryByText("Minh")).not.toBeInTheDocument();
  fireEvent.click(
    table.getByRole("button", { name: "Cách tính lương của Lan" }),
  );
  expect(table.getByText(/30 ngày của tháng = 300\.000/)).toBeInTheDocument();
});

it("does not change a closed month", () => {
  show({ closed_at: "2026-12-01T01:00:00Z", closed_by_name: "Hoa" });
  expect(screen.getByRole("button", { name: "Lương cứng" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Quy tắc" })).toBeDisabled();
  expect(screen.queryByText(/Còn thiếu/)).not.toBeInTheDocument();
});

it("fills in two days off and the overtime rates", async () => {
  saveRules.mockResolvedValue({ errors: { days_off: "Nhập số từ 0 đến 31." } });
  show();
  fireEvent.click(screen.getByRole("button", { name: "Đặt quy tắc" }));
  expect(screen.getByLabelText("Được nghỉ mỗi tháng")).toHaveValue("2");
  expect(screen.getByLabelText("Ngày thường")).toHaveValue("1,5");
  fireEvent.click(screen.getByRole("button", { name: "Lưu quy tắc" }));
  expect(await screen.findByText("Nhập số từ 0 đến 31.")).toBeInTheDocument();
});

it("shows a director the pay without rules or salaries to set (FR-A09)", () => {
  show({}, false);
  for (const name of ["Quy tắc", "Lương cứng", "Đặt quy tắc", "Nhập lương"]) {
    expect(screen.queryByRole("button", { name })).toBeNull();
  }
  expect(screen.getByText("Đã nhập 0/2 người")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Xuất Excel" })).toBeEnabled();
});

it("shows a person's pay step by step, for the director to follow (FR-H16)", () => {
  // Like Bà 2 in November: half days, a few whole ones and two days off.
  const symbols = [
    ...Array(23).fill("X/2"),
    ...Array(5).fill("X"),
    "OFF",
    "OFF",
  ];
  const payroll = payrollOf(
    sheetOf({
      month: "2026-11",
      today: "2026-12-22",
      people: [employee(1, "Bà 2")],
      days: {
        [id(1)]: Object.fromEntries(
          symbols.map((symbol, i) => [i + 1, day(symbol, 1)]),
        ),
      },
      payroll: {
        rules,
        pay: {
          [id(1)]: {
            salary: 9_000_000,
            days_off: null,
            from_month: "2026-11-01",
          },
        },
      },
    }),
  );
  render(<HowItAddsUp row={payroll.groups[0].rows[0]} payroll={payroll} />);
  const table = screen.getByRole("table");
  expect(within(table).getByText("Nửa công")).toBeInTheDocument();
  expect(within(table).getByText("23")).toBeInTheDocument();
  expect(within(table).getByText("16,5 công")).toBeInTheDocument();
  expect(screen.getByText("Đã nghỉ: 13,5 ngày")).toBeInTheDocument();
  expect(screen.getByText("Nghỉ quá mức: 11,5 ngày")).toBeInTheDocument();
  expect(screen.getByText("Tiền ngày công").closest("div")).toHaveTextContent(
    "4.950.000",
  );
  expect(screen.queryByText(/nghỉ có lương/)).not.toBeInTheDocument();
  expect(screen.getByText("Tổng lương").closest("div")).toHaveTextContent(
    "4.950.000",
  );
});
