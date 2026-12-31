import type { Row } from "write-excel-file/node";

import { formatDays } from "@/lib/attendance/days";
import {
  turnName,
  type Payroll,
  type PayRow,
  type PaySum,
} from "@/lib/attendance/payroll";
import type { PayrollRules } from "@/lib/attendance/types";
import { monthPeriod } from "@/lib/finance/period";
import { formatDateTime } from "@/lib/format";

/** The payroll of a month in Excel, with a place to sign (FR-H15). Amounts are values (ADR 0011). */

const BORDER = { borderStyle: "thin", borderColor: "#D1D5DB" } as const;
const HEAD = {
  type: String,
  fontWeight: "bold",
  backgroundColor: "#1F2937",
  textColor: "#FFFFFF",
  align: "center",
  alignVertical: "center",
  wrap: true,
} as const;
const SUM = { fontWeight: "bold", backgroundColor: "#F3F4F6" } as const;

const text = (value: string, style = {}) => ({
  value,
  type: String,
  ...BORDER,
  ...style,
});
const money = (value: number, style = {}) => ({
  value,
  type: Number,
  format: "#,##0",
  ...BORDER,
  ...style,
});
const days = (value: number, style = {}) => ({
  value,
  type: Number,
  format: Number.isInteger(value) ? "0" : "0.0#",
  align: "center" as const,
  ...BORDER,
  ...style,
});
const hours = (minutes: number) => days(Math.round(minutes / 0.6) / 100);
/** Days as the person counts them: sessions for who is paid by the session (FR-H19). */
const turns = (value: number, share: number, style = {}) => {
  const count = value / share;
  return share === 1
    ? days(value, style)
    : days(count, {
        format: `${Number.isInteger(count) ? "0" : "0.0#"}" ${turnName(share)}"`,
        ...style,
      });
};

const COLUMNS: Array<[title: string, width: number]> = [
  ["STT", 5],
  ["Mã NV", 9],
  ["Họ và tên", 22],
  ["Mức lương", 18],
  ["Ngày công", 8],
  ["Nghỉ hưởng lương", 9],
  ["Nghỉ quá mức", 8],
  ["Nghỉ bù tháng sau", 8],
  ["Ngày tính lương", 9],
  ["Tăng ca ngày thường (giờ)", 11],
  ["Tăng ca ngày nghỉ (giờ)", 11],
  ["Tăng ca ngày lễ (giờ)", 11],
  ["Lương ngày công", 14],
  ["Tiền tăng ca", 13],
  ["Tổng lương", 15],
  ["Ký nhận", 16],
];
/** Columns before the amounts: the title of a sum spans them. */
const BEFORE_AMOUNTS = 12;

/** The rules of the month in one sentence, for whoever checks the file. */
export const rulesText = (
  rules: PayrollRules,
  monthDays: number,
  { byDay, wageWithDaysOff, bySession }: Partial<PaySum> = {},
): string =>
  [
    `Lương 1 ngày = lương cứng / ${monthDays} ngày`,
    ...(rules.days_off_paid
      ? [
          `được nghỉ ${formatDays(rules.days_off)} ngày/tháng có lương, nghỉ quá thì trừ lương theo ngày hoặc nửa ngày`,
          "không nghỉ hết thì được nghỉ bù trong tháng sau, không cộng dồn, không trả thành tiền",
        ]
      : [
          `được nghỉ ${formatDays(rules.days_off)} ngày/tháng, không tính lương`,
        ]),
    ...(wageWithDaysOff
      ? ["lương theo ngày có phép = mức một ngày × ngày tính lương"]
      : []),
    ...(byDay
      ? ["lương theo ngày = mức một ngày × ngày công, không tính ngày nghỉ"]
      : []),
    ...(bySession
      ? ["lương theo buổi = mức một buổi × số buổi tính lương"]
      : []),
    `1 ngày = ${formatDays(rules.hours_per_day)} giờ`,
    `tăng ca ngày thường ×${formatDays(rules.ot_normal)}, ngày nghỉ ×${formatDays(rules.ot_rest_day)}, ngày lễ ×${formatDays(rules.ot_holiday)}`,
  ].join("; ");

const blanks = (count: number) => Array.from({ length: count }, () => null);

function personRow(row: PayRow, index: number): Row {
  const { person, totals, pay, share } = row;
  return [
    days(index),
    text(person.code),
    text(person.full_name),
    row.wage !== null
      ? money(row.wage, { format: `#,##0"/${turnName(share)}"` })
      : row.salary !== null
        ? money(row.salary)
        : text("Chưa nhập", { align: "right" }),
    turns(totals.work, share),
    turns(row.paidDays - totals.work, share),
    turns(row.over, share),
    turns(row.saved, share),
    turns(row.paidDays, share, { fontWeight: "bold" }),
    hours(totals.overtime.normal),
    hours(totals.overtime.rest_day),
    hours(totals.overtime.holiday),
    ...(pay
      ? [
          money(pay.days),
          money(pay.overtime),
          money(pay.total, { fontWeight: "bold" }),
        ]
      : [text(""), text(""), text("Chưa tính được")]),
    text(""),
  ];
}

const sumRow = (title: string, sum: PaySum): Row => [
  text(title, { columnSpan: BEFORE_AMOUNTS, ...SUM }),
  ...blanks(BEFORE_AMOUNTS - 1),
  money(sum.days, SUM),
  money(sum.overtime, SUM),
  money(sum.total, SUM),
  text("", SUM),
];

export function payrollSheet(payroll: Payroll) {
  const { rules } = payroll.terms;
  const line = (value: string, style = {}): Row => [
    { value, type: String, columnSpan: COLUMNS.length, ...style },
    ...blanks(COLUMNS.length - 1),
  ];
  const how = rules
    ? rulesText(rules, payroll.days, payroll.sum)
    : "Chưa đặt quy tắc tính lương";
  let index = 0;
  const data: Row[] = [
    line(`BẢNG LƯƠNG ${monthPeriod(payroll.month).label.toUpperCase()}`, {
      fontWeight: "bold",
      fontSize: 14,
      align: "center",
    }),
    line(
      payroll.closed_at
        ? `Đã chốt bởi ${payroll.closed_by_name}, ${formatDateTime(payroll.closed_at)}`
        : "TẠM TÍNH, tháng chưa chốt công",
      { align: "center" },
    ),
    line(how, {
      align: "center",
      alignVertical: "center",
      wrap: true,
      // Excel cuts a merged cell off instead of making it higher.
      height: 16 * Math.ceil(how.length / 170),
    }),
    COLUMNS.map(([value]) => ({ value, height: 58, ...HEAD })),
    ...payroll.groups.flatMap((group): Row[] => [
      line(`${group.name} (${group.rows.length} người)`, SUM),
      ...group.rows.map((row) => personRow(row, (index += 1))),
      sumRow(`Cộng ${group.name}`, group.sum),
    ]),
    sumRow("TỔNG CỘNG", payroll.sum),
  ];
  return {
    sheet: "Bảng lương",
    data,
    columns: COLUMNS.map(([, width]) => ({ width })),
    stickyRowsCount: 4,
    stickyColumnsCount: 3,
    orientation: "landscape" as const,
  };
}
