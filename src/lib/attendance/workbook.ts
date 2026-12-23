import type { Row } from "write-excel-file/node";

import {
  byDepartment,
  cellText,
  codesById,
  dateOf,
  isEmployed,
  monthDays,
  totalsOf,
  valuesOf,
} from "@/lib/attendance/days";
import {
  CATEGORY,
  OVERTIME_KIND,
  type AttendanceCategory,
  type AttendanceSheet,
} from "@/lib/attendance/types";
import { WEEKDAYS } from "@/lib/calendar";
import { monthPeriod } from "@/lib/finance/period";
import { formatDate, formatDateTime } from "@/lib/format";

/**
 * The Excel file of a month (FR-H09): the timesheet to sign, a summary per person to
 * work out pay with, and the details behind it. Totals are values (ADR 0011).
 */

const HEAD = {
  fontWeight: "bold",
  backgroundColor: "#1F2937",
  textColor: "#FFFFFF",
  align: "center",
  alignVertical: "center",
  wrap: true,
} as const;
const BORDER = { borderStyle: "thin", borderColor: "#D1D5DB" } as const;
const GROUP = { fontWeight: "bold", backgroundColor: "#F3F4F6" } as const;
const REST_COLOR = "#E5E7EB";
/** The tints of the screen, as solid colours. */
const FILL: Record<AttendanceCategory, string | undefined> = {
  work: undefined,
  paid_leave: "#DBEAFE",
  holiday: "#DBEAFE",
  rest: REST_COLOR,
  sick: "#FEF3C7",
  unpaid: "#FFEDD5",
  absent: "#FECACA",
};

const num = (value: number, style = {}) => ({
  value,
  type: Number,
  format: Number.isInteger(value) ? "0" : "0.0#",
  align: "center" as const,
  ...BORDER,
  ...style,
});
const hoursOf = (minutes: number) => Math.round((minutes / 60) * 100) / 100;
const text = (value: string | null, style = {}) => ({
  value: value ?? "",
  type: String,
  ...BORDER,
  ...style,
});

const SUMS = ["Công", "Nghỉ có lương", "Ốm", "Không lương", "Tăng ca (giờ)"];

export function attendanceSheets(sheet: AttendanceSheet) {
  const days = monthDays(sheet.month, sheet.holidays);
  const codes = codesById(sheet.codes);
  const groups = byDepartment(sheet.people);
  const people = groups.flatMap((group) => group.people);
  const totals = new Map(
    people.map((person) => [
      person.id,
      totalsOf(person, valuesOf(sheet, person.id), days, codes, sheet.today),
    ]),
  );
  const label = monthPeriod(sheet.month).label;
  const width = 3 + days.length + SUMS.length;
  const status = sheet.closed_at
    ? `Đã chốt bởi ${sheet.closed_by_name}, ${formatDateTime(sheet.closed_at)}`
    : `CHƯA CHỐT, số liệu đến ngày ${formatDate(sheet.today)}`;

  // ------------------------------------------------------------ Timesheet
  const title = (value: string, style = {}): Row => [
    { value, columnSpan: width, align: "center", ...style },
  ];
  const table: Row[] = [
    title(`BẢNG CHẤM CÔNG ${label.toUpperCase()}`, {
      fontWeight: "bold",
      fontSize: 14,
    }),
    title(status),
    [],
    [
      ...["STT", "Mã NV", "Họ và tên"].map((value) => ({ value, ...HEAD })),
      ...days.map(({ day, weekday, holiday }) => ({
        value: `${day}\n${holiday ? "Lễ" : WEEKDAYS[weekday]}`,
        ...HEAD,
        ...(holiday || weekday === 0 ? { backgroundColor: "#6B7280" } : {}),
      })),
      ...SUMS.map((value) => ({ value, ...HEAD })),
    ],
  ];
  let index = 0;
  for (const group of groups) {
    table.push([
      { value: group.name, columnSpan: width, ...GROUP },
      ...Array.from({ length: width - 1 }, () => null),
    ]);
    for (const person of group.people) {
      const values = valuesOf(sheet, person.id);
      const sum = totals.get(person.id)!;
      table.push([
        num((index += 1)),
        text(person.code),
        text(person.full_name),
        ...days.map(({ day, date }) => {
          const value = values[day];
          const code = value && codes.get(value.code_id);
          const color = code
            ? FILL[code.category]
            : isEmployed(person, date)
              ? undefined
              : REST_COLOR;
          return text(cellText(value, codes), {
            align: "center",
            ...(color ? { backgroundColor: color } : {}),
          });
        }),
        num(sum.work, { fontWeight: "bold" }),
        num(sum.leave + sum.holiday),
        num(sum.sick),
        num(sum.unpaid + sum.absent),
        num(hoursOf(sum.overtimeTotal)),
      ]);
    }
  }
  table.push(
    [],
    title(
      `Ký hiệu: ${sheet.codes
        .filter((code) => code.is_active)
        .map((code) => `${code.code} = ${code.name}`)
        .join("; ")}; X+2 = thêm 2 giờ tăng ca`,
      { align: "left", wrap: true, height: 30 },
    ),
    [],
    signatures(width),
  );

  // -------------------------------------------------------------- Summary
  const used = sheet.codes.filter((code) =>
    people.some((person) =>
      Object.values(valuesOf(sheet, person.id)).some(
        (value) => value.code_id === code.id,
      ),
    ),
  );
  const summaryHead = [
    "STT",
    "Mã NV",
    "Họ và tên",
    "Bộ phận",
    "Chức danh",
    "Số công",
    "Nghỉ phép",
    "Nghỉ lễ",
    "Ngày hưởng lương",
    "Ốm",
    "Nghỉ không lương",
    "Vắng không phép",
    "Ngày nghỉ, nghỉ bù",
    "Tăng ca ngày thường (giờ)",
    "Tăng ca ngày nghỉ (giờ)",
    "Tăng ca ngày lễ (giờ)",
    "Chưa chấm (ngày)",
    ...used.map((code) => `${code.code}: ${code.name}`),
  ];
  const summary: Row[] = [
    [{ value: `Tổng hợp công ${label}`, fontWeight: "bold", fontSize: 14 }],
    [{ value: status }],
    summaryHead.map((value) => ({ value, ...HEAD })),
    ...people.map((person, i): Row => {
      const sum = totals.get(person.id)!;
      const values = Object.values(valuesOf(sheet, person.id));
      return [
        num(i + 1),
        text(person.code),
        text(person.full_name),
        text(person.department),
        text(person.job_title),
        num(sum.work, { fontWeight: "bold" }),
        num(sum.leave),
        num(sum.holiday),
        num(sum.paid, { fontWeight: "bold" }),
        num(sum.sick),
        num(sum.unpaid),
        num(sum.absent),
        num(sum.rest),
        num(hoursOf(sum.overtime.normal)),
        num(hoursOf(sum.overtime.rest_day)),
        num(hoursOf(sum.overtime.holiday)),
        num(sum.missing),
        ...used.map((code) =>
          num(values.filter((value) => value.code_id === code.id).length),
        ),
      ];
    }),
  ];

  // -------------------------------------------------------------- Details
  const details: Row[] = [
    [
      "Ngày",
      "Mã NV",
      "Họ và tên",
      "Bộ phận",
      "Ký hiệu",
      "Nhóm",
      "Tăng ca (giờ)",
      "Loại tăng ca",
      "Giờ vào",
      "Giờ ra",
      "Ghi chú",
    ].map((value) => ({ value, ...HEAD })),
    ...days.flatMap(({ day }) =>
      people.flatMap((person): Row[] => {
        const value = valuesOf(sheet, person.id)[day];
        if (
          !value ||
          !(
            value.overtime_minutes ||
            value.note ||
            value.time_in ||
            value.time_out
          )
        ) {
          return [];
        }
        const code = codes.get(value.code_id);
        return [
          [
            {
              value: new Date(`${dateOf(sheet.month, day)}T00:00:00Z`),
              type: Date,
              format: "dd/mm/yyyy",
              ...BORDER,
            },
            text(person.code),
            text(person.full_name),
            text(person.department),
            text(code?.code ?? "", { align: "center" }),
            text(code ? CATEGORY[code.category].label : ""),
            num(hoursOf(value.overtime_minutes)),
            text(value.overtime_kind && OVERTIME_KIND[value.overtime_kind]),
            text(value.time_in, { align: "center" }),
            text(value.time_out, { align: "center" }),
            text(value.note, { wrap: true }),
          ],
        ];
      }),
    ),
  ];

  return [
    {
      sheet: "Bảng chấm công",
      data: table,
      columns: [
        { width: 5 },
        { width: 9 },
        { width: 24 },
        ...days.map(() => ({ width: 5.5 })),
        ...SUMS.map(() => ({ width: 9 })),
      ],
      stickyRowsCount: 4,
      stickyColumnsCount: 3,
      orientation: "landscape" as const,
    },
    {
      sheet: "Tổng hợp",
      data: summary,
      columns: summaryHead.map((_, i) => ({
        width: [5, 9, 24, 16, 16][i] ?? 11,
      })),
      stickyRowsCount: 3,
      stickyColumnsCount: 3,
      orientation: "landscape" as const,
    },
    {
      sheet: "Tăng ca, ghi chú",
      data: details,
      columns: [12, 9, 24, 16, 9, 18, 10, 16, 9, 9, 40].map((width) => ({
        width,
      })),
      stickyRowsCount: 1,
      orientation: "landscape" as const,
    },
  ];
}

export const SIGNERS = ["Người chấm công", "Phụ trách bộ phận", "Quản lý"];

/** Three places to sign, spread over the width of the table. */
function signatures(width: number): Row {
  const each = Math.floor(width / SIGNERS.length);
  return SIGNERS.flatMap((value) => [
    {
      value: `${value}\n(Ký, ghi rõ họ tên)`,
      columnSpan: each,
      align: "center" as const,
      alignVertical: "top" as const,
      wrap: true,
      height: 80,
    },
    ...Array.from({ length: each - 1 }, () => null),
  ]);
}
