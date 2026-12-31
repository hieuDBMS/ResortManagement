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
  fireEvent.change(screen.getByLabelText("Lương cả tháng của Lan"), {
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
    {
      employee_id: id(1),
      monthly_salary: 9_000_000,
      daily_wage: null,
      half_day: false,
      days_off: 1.5,
    },
  ]);
});

/** Lan has a salary, Minh a wage of 240,000 a day (FR-H18). */
const mixed = {
  [id(1)]: { salary: 9_000_000, days_off: 1, from_month: "2026-11-01" },
  [id(2)]: {
    salary: null,
    daily_wage: 240_000,
    days_off: null,
    from_month: "2026-11-01",
  },
};
const openPay = () => {
  show({ payroll: { rules: { ...rules, days_off_paid: true }, pay: mixed } });
  fireEvent.click(screen.getByRole("button", { name: "Mức lương" }));
};

it("changes a person to pay by the day without keeping the monthly amount", async () => {
  saveSalaries.mockResolvedValue({ ok: true, message: "Đã lưu lương." });
  openPay();
  expect(screen.getByText(/· 1 người theo ngày/)).toBeInTheDocument();
  expect(screen.getByLabelText("Lương một ngày của Minh")).toHaveValue(
    "240.000",
  );
  expect(screen.getByLabelText("Ngày nghỉ mỗi tháng của Minh")).toHaveValue("");

  const kind = screen.getByLabelText("Cách trả lương của Lan");
  fireEvent.change(kind, { target: { value: "day" } });
  const wage = screen.getByLabelText("Lương một ngày của Lan");
  expect(wage).toHaveValue("");
  const save = screen.getByRole("button", { name: "Lưu lương của 1 người" });
  fireEvent.click(save);
  expect(screen.getByText("Nhập lương một ngày.")).toBeInTheDocument();
  expect(wage).toHaveFocus();
  fireEvent.change(wage, { target: { value: "90000000" } });
  fireEvent.click(save);
  expect(screen.getByText(/Lương một ngày tối đa/)).toBeInTheDocument();
  expect(saveSalaries).not.toHaveBeenCalled();

  fireEvent.change(wage, { target: { value: "300000" } });
  fireEvent.click(save);
  expect(await screen.findByText("Đã lưu lương.")).toBeInTheDocument();
  expect(saveSalaries).toHaveBeenCalledWith("2026-11", [
    {
      employee_id: id(1),
      monthly_salary: null,
      daily_wage: 300_000,
      half_day: false,
      days_off: null,
    },
  ]);
});

it("gives a daily wage paid days off, and says what a full month brings (FR-H20)", async () => {
  saveSalaries.mockResolvedValue({ ok: true, message: "Đã lưu lương." });
  openPay();
  const off = screen.getByLabelText("Ngày nghỉ mỗi tháng của Minh");
  // None is what the empty field says already.
  fireEvent.change(off, { target: { value: "0" } });
  expect(screen.queryByText(/ngày nghỉ hưởng lương/)).toBeNull();
  fireEvent.change(off, { target: { value: "2" } });
  expect(screen.getByText(/Có 2 ngày nghỉ hưởng lương/)).toHaveTextContent(
    /làm đủ 30 ngày của tháng nhận 7\.200\.000/,
  );
  // Known now: part of the total of a month.
  expect(screen.queryByText(/người theo ngày/)).toBeNull();
  expect(screen.getByText(/^16\.200\.000/)).toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", { name: "Lưu lương của 1 người" }),
  );
  expect(await screen.findByText("Đã lưu lương.")).toBeInTheDocument();
  expect(saveSalaries).toHaveBeenCalledWith("2026-11", [
    {
      employee_id: id(2),
      monthly_salary: null,
      daily_wage: 240_000,
      half_day: false,
      days_off: 2,
    },
  ]);
});

it("brings the saved amount back when the way of paying is changed back", () => {
  openPay();
  const kind = screen.getByLabelText("Cách trả lương của Lan");
  fireEvent.change(kind, { target: { value: "day" } });
  fireEvent.change(kind, { target: { value: "month" } });
  expect(screen.getByLabelText("Lương cả tháng của Lan")).toHaveValue(
    "9.000.000",
  );
  expect(screen.getByLabelText("Ngày nghỉ mỗi tháng của Lan")).toHaveValue("1");
  expect(
    screen.getByRole("button", { name: "Chưa có thay đổi" }),
  ).toBeDisabled();
});

it("keeps the salary for one session a day, and says what a month brings (FR-H19)", async () => {
  saveSalaries.mockResolvedValue({ ok: true, message: "Đã lưu lương." });
  openPay();
  fireEvent.change(screen.getByLabelText("Cách trả lương của Lan"), {
    target: { value: "half" },
  });
  expect(screen.getByLabelText("Lương cả tháng của Lan")).toHaveValue(
    "9.000.000",
  );
  expect(screen.getByText(/làm đủ tháng nhận/)).toHaveTextContent("4.500.000");
  fireEvent.click(
    screen.getByRole("button", { name: "Lưu lương của 1 người" }),
  );
  expect(await screen.findByText("Đã lưu lương.")).toBeInTheDocument();
  expect(saveSalaries).toHaveBeenCalledWith("2026-11", [
    {
      employee_id: id(1),
      monthly_salary: 9_000_000,
      daily_wage: null,
      half_day: true,
      days_off: 1,
    },
  ]);
});

it("counts the days off of one session a day in sessions (FR-H19)", () => {
  showPaid(["OFF", "OFF", "OFF", ...Array(27).fill("X/2")], 0, true);
  const table = within(screen.getByRole("table"));
  expect(table.getByText(/9\.000\.000.*\(1 buổi\/ngày\)/)).toBeInTheDocument();
  expect(table.getByText(/3\/2 buổi/)).toBeInTheDocument();
  expect(table.getByText("Quá 1")).toBeInTheDocument();
  fireEvent.click(
    table.getByRole("button", { name: "Cách tính lương của Lan" }),
  );
  expect(
    table.getByText("Được nghỉ có lương: 2 buổi/tháng"),
  ).toBeInTheDocument();
  expect(table.getByText("Đã nghỉ: 3 buổi")).toBeInTheDocument();
  expect(
    table.getByText("Nghỉ quá mức: 1 buổi").closest("div"),
  ).toHaveTextContent("Trừ lương: 1 buổi × 150.000");
  expect(screen.getByText("Tiền ngày công").closest("div")).toHaveTextContent(
    /\(13,5 công \+ 1 ngày nghỉ có lương\) × 300\.000.*4\.350\.000/,
  );
});

it("shows a daily wage as one, and explains the pay from it (FR-H18)", () => {
  show({
    today: "2026-12-22",
    people: [employee(2, "Minh")],
    days: {
      [id(2)]: Object.fromEntries(
        [...Array(13).fill("X"), "X/2", "X/2", ...Array(15).fill("OFF")].map(
          (symbol, i) => [i + 1, day(symbol, 1)],
        ),
      ),
    },
    payroll: { rules: { ...rules, days_off_paid: true }, pay: mixed },
  });
  const table = within(screen.getByRole("table"));
  expect(table.getByText(/^240\.000.*\/ngày$/)).toBeInTheDocument();
  expect(table.getByText("Không tính")).toBeInTheDocument();
  fireEvent.click(
    table.getByRole("button", { name: "Cách tính lương của Minh" }),
  );
  expect(table.getByText(/Tính lương theo ngày đi làm/)).toBeInTheDocument();
  expect(table.queryByText(/Nghỉ quá mức/)).not.toBeInTheDocument();
  expect(screen.getByText("Tiền ngày công").closest("div")).toHaveTextContent(
    /14 công × 240\.000.*3\.360\.000/,
  );
});

it("explains a daily wage with paid days off (FR-H20)", () => {
  show({
    today: "2026-12-22",
    people: [employee(2, "Minh")],
    days: {
      [id(2)]: Object.fromEntries(
        [...Array(3).fill("OFF"), ...Array(27).fill("X")].map((symbol, i) => [
          i + 1,
          day(symbol, 1),
        ]),
      ),
    },
    payroll: {
      rules: { ...rules, days_off_paid: true },
      pay: { [id(2)]: { ...mixed[id(2)], days_off: 2 } },
    },
  });
  const table = within(screen.getByRole("table"));
  expect(table.getByText(/^240\.000.*\/ngày$/)).toBeInTheDocument();
  expect(table.getByText(/3\/2 ngày/)).toBeInTheDocument();
  fireEvent.click(
    table.getByRole("button", { name: "Cách tính lương của Minh" }),
  );
  expect(
    table.getByText("Nghỉ quá mức: 1 ngày").closest("div"),
  ).toHaveTextContent("Trừ lương: 1 ngày × 240.000");
  expect(screen.getByText("Tiền ngày công").closest("div")).toHaveTextContent(
    /\(27 công \+ 2 ngày nghỉ có lương\) × 240\.000.*6\.960\.000/,
  );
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
  expect(screen.getByText("Nhập lương cả tháng.")).toBeInTheDocument();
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
  expect(screen.getByRole("button", { name: "Mức lương" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Quy tắc" })).toBeDisabled();
  expect(screen.queryByText(/Còn thiếu/)).not.toBeInTheDocument();
});

it("fills in two days off and the overtime rates", async () => {
  saveRules.mockResolvedValue({ errors: { days_off: "Nhập số từ 0 đến 31." } });
  show();
  fireEvent.click(screen.getByRole("button", { name: "Đặt quy tắc" }));
  expect(screen.getByLabelText("Nghỉ mỗi tháng")).toHaveValue("2");
  expect(screen.getByLabelText("Những ngày này")).toHaveValue("yes");
  expect(screen.getByLabelText("Ngày thường")).toHaveValue("1,5");
  fireEvent.click(screen.getByRole("button", { name: "Lưu quy tắc" }));
  expect(await screen.findByText("Nhập số từ 0 đến 31.")).toBeInTheDocument();
});

it("shows a director the pay without rules or salaries to set (FR-A09)", () => {
  show({}, false);
  for (const name of ["Quy tắc", "Mức lương", "Đặt quy tắc", "Nhập lương"]) {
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

/** Lan in November: `symbols` for the first days, "X" for the rest; days off are paid. */
const showPaid = (symbols: string[], carried = 0, half_day = false) =>
  show({
    today: "2026-12-22",
    people: [employee(1, "Lan")],
    days: {
      [id(1)]: Object.fromEntries(
        Array.from({ length: 30 }, (_, i) => [
          i + 1,
          day(symbols[i] ?? "X", 1),
        ]),
      ),
    },
    payroll: {
      rules: { ...rules, days_off_paid: true },
      pay: {
        [id(1)]: {
          salary: 9_000_000,
          half_day,
          days_off: null,
          from_month: "2026-11-01",
        },
      },
      carried: carried > 0 ? { [id(1)]: carried } : {},
    },
  });

it("names the days off that are paid and takes the others off the pay (FR-H11)", () => {
  showPaid(["OFF", "OFF", "X/2"]);
  fireEvent.click(
    screen.getByRole("button", { name: "Cách tính lương của Lan" }),
  );
  expect(screen.getByText("Được nghỉ có lương: 2 ngày/tháng")).toBeVisible();
  expect(
    screen.getByText("Nghỉ quá mức: 0,5 ngày").closest("div"),
  ).toHaveTextContent("Trừ lương: 0,5 ngày × 300.000");
  expect(screen.getByText("Tiền ngày công").closest("div")).toHaveTextContent(
    /\(27,5 công \+ 2 ngày nghỉ có lương\) × 300\.000.*8\.850\.000/,
  );
});

it("shows the days off saved for later instead of money for them (FR-H17)", () => {
  showPaid([], 1);
  const table = within(screen.getByRole("table"));
  expect(table.getByText("0/3 ngày")).toBeInTheDocument();
  expect(table.getByText("3 ngày")).toBeInTheDocument();
  expect(screen.queryByText("Ngày nghỉ không dùng")).not.toBeInTheDocument();
  fireEvent.click(
    table.getByRole("button", { name: "Cách tính lương của Lan" }),
  );
  expect(table.getByText("Nghỉ bù để dành: 3 ngày")).toBeInTheDocument();
  expect(
    table.getByText(/\+ 1 ngày nghỉ bù để dành từ trước/),
  ).toBeInTheDocument();
});

it("has no column of saved days while days off are not paid", () => {
  show();
  expect(
    screen.queryByRole("columnheader", { name: "Nghỉ bù" }),
  ).not.toBeInTheDocument();
});
